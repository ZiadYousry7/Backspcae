import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DataSource } from 'typeorm';
import { AlertsService } from '../../common/alerts/alerts.service';
import { SettingsService } from '../../common/settings/settings.service';
import { StorageService } from '../../common/storage/storage.service';

const cairoHm = (d: Date | null) => (d ? new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(d)) : '—');

/**
 * Background jobs. Each run takes a Postgres advisory lock so only one API instance executes a job at a time
 * (safe for horizontal scaling). Jobs are idempotent and can be triggered manually from tests.
 */
@Injectable()
export class JobsService implements OnApplicationBootstrap {
  private readonly log = new Logger('Jobs');
  constructor(private ds: DataSource, private settings: SettingsService, private alerts: AlertsService, private storage: StorageService) {}

  onApplicationBootstrap() {
    if (process.env.DISABLE_JOBS === 'true') this.log.warn('Background jobs disabled (DISABLE_JOBS=true)');
  }

  private async locked(id: number, name: string, fn: () => Promise<Record<string, number>>) {
    if (process.env.DISABLE_JOBS === 'true') return null;
    const qr = this.ds.createQueryRunner();
    await qr.connect();
    try {
      const [{ ok }] = await qr.query(`SELECT pg_try_advisory_lock($1) AS ok`, [id]);
      if (!ok) return null;
      try {
        const res = await fn();
        if (Object.values(res).some((n) => n > 0)) this.log.log(`${name}: ${JSON.stringify(res)}`);
        return res;
      } finally { await qr.query(`SELECT pg_advisory_unlock($1)`, [id]); }
    } catch (e) {
      this.log.error(`${name} failed: ${(e as Error).message}`);
      return null;
    } finally { await qr.release(); }
  }

  @Cron(CronExpression.EVERY_MINUTE)
  everyMinute() { return this.locked(91001, 'sessions', () => this.expireSessions()); }

  @Cron('*/5 * * * *')
  everyFive() {
    return this.locked(91002, 'monitoring', async () => ({ ...(await this.markMissedVisits()), ...(await this.offlineAlerts()), ...(await this.pendingSyncAlerts()) }));
  }

  @Cron('17 3 * * *', { timeZone: 'Africa/Cairo' })
  nightly() { return this.locked(91003, 'retention', () => this.retention()); }

  /** Ends sessions past their expiry (max hours / end of working window). Offline authorizations keep their own expiry. */
  async expireSessions() {
    const r = await this.ds.query(
      `UPDATE work_sessions SET status = 'EXPIRED', ended_at = now(), end_reason = 'EXPIRED' WHERE status = 'ACTIVE' AND expires_at < now() RETURNING id`);
    return { expiredSessions: r[0]?.length ?? 0 };
  }

  /** PLANNED visits whose window ended more than `visits.missed_after_min` ago become MISSED (still startable if an offline record syncs later). */
  async markMissedVisits() {
    const after = await this.settings.get<number>('visits.missed_after_min');
    const [rows]: [{ id: string; coordinator_id: string; branch_id: string; name_ar: string; name_en: string; scheduled_date: string; area_id: string }[], number] = await this.ds.query(
      `UPDATE scheduled_visits sv SET status = 'MISSED', updated_at = now()
         FROM branches b
        WHERE b.id = sv.branch_id AND sv.status = 'PLANNED'
          AND ((sv.scheduled_date + sv.scheduled_end_time::time) AT TIME ZONE 'Africa/Cairo') + ($1 || ' minutes')::interval < now()
        RETURNING sv.id, sv.coordinator_id, sv.branch_id, b.name_ar, b.name_en, to_char(sv.scheduled_date, 'YYYY-MM-DD') AS scheduled_date, b.area_id`, [String(after)]);
    for (const r of rows) {
      await this.alerts.raise({
        type: 'MISSED_VISIT', titleAr: `زيارة فائتة: ${r.name_ar}`, titleEn: `Missed visit: ${r.name_en}`, message: r.scheduled_date,
        subjectUserId: r.coordinator_id, areaId: r.area_id, entityType: 'scheduled_visit', entityId: r.id, dedupeKey: `MISSED_VISIT:${r.id}`,
      });
    }
    return { missedVisits: rows.length };
  }

  /** Active sessions that stopped reporting location for longer than `tracking.offline_alert_minutes`. */
  async offlineAlerts() {
    const mins = await this.settings.get<number>('tracking.offline_alert_minutes');
    const rows: { id: string; user_id: string; area_id: string; name_ar: string; name_en: string; last: Date | null }[] = await this.ds.query(
      `SELECT s.id, s.user_id, s.area_id, u.full_name_ar AS name_ar, u.full_name_en AS name_en, COALESCE(s.last_location_at, s.started_at) AS last
         FROM work_sessions s JOIN users u ON u.id = s.user_id
        WHERE s.status = 'ACTIVE' AND s.expires_at > now() AND COALESCE(s.last_location_at, s.started_at) < now() - ($1 || ' minutes')::interval`, [String(mins)]);
    let raised = 0;
    for (const r of rows) {
      const a = await this.alerts.raise({
        // Titles carry the last-seen Cairo time in both languages; causes (no network, battery saver, OS limits) are explained on the live map.
        type: 'LONG_OFFLINE', titleAr: `انقطاع طويل: ${r.name_ar} — آخر موقع ${cairoHm(r.last)}`, titleEn: `Long offline: ${r.name_en} — last location ${cairoHm(r.last)}`,
        message: r.last ? new Date(r.last).toISOString() : undefined,
        subjectUserId: r.user_id, areaId: r.area_id, entityType: 'work_session', entityId: r.id, dedupeKey: `LONG_OFFLINE:${r.id}:${Math.floor(Date.now() / 3_600_000)}`,
      });
      if (a) raised++;
    }
    return { offlineAlerts: raised };
  }

  /** Devices reporting unsynced records for more than an hour. */
  async pendingSyncAlerts() {
    const rows: { id: string; user_id: string; area_id: string; name_ar: string; name_en: string; n: number }[] = await this.ds.query(
      `SELECT s.id, s.user_id, s.area_id, u.full_name_ar AS name_ar, u.full_name_en AS name_en, s.pending_sync_count AS n
         FROM work_sessions s JOIN users u ON u.id = s.user_id
        WHERE s.status = 'ACTIVE' AND s.pending_sync_count > 0 AND COALESCE(s.last_sync_at, s.started_at) < now() - interval '60 minutes'`);
    let raised = 0;
    for (const r of rows) {
      const a = await this.alerts.raise({
        type: 'PENDING_SYNC', titleAr: `بيانات غير مُزامنة: ${r.name_ar} (${r.n})`, titleEn: `Pending sync: ${r.name_en} (${r.n})`,
        subjectUserId: r.user_id, areaId: r.area_id, entityType: 'work_session', entityId: r.id, dedupeKey: `PENDING_SYNC:${r.id}:${Math.floor(Date.now() / 3_600_000)}`,
      });
      if (a) raised++;
    }
    return { pendingSyncAlerts: raised };
  }

  /** Privacy retention (configurable). Uses a transaction-local flag that the append-only triggers honour for purge only. */
  async retention() {
    const loc = await this.settings.get<number>('privacy.location_retention_days');
    const photo = await this.settings.get<number>('privacy.photo_retention_days');
    const audit = await this.settings.get<number>('privacy.audit_retention_days');
    const out = { locationLogs: 0, loginHistory: 0, auditLogs: 0, photos: 0 };
    await this.ds.transaction(async (em) => {
      await em.query(`SET LOCAL mfo.retention_purge = 'on'`);
      out.locationLogs = (await em.query(`DELETE FROM location_logs WHERE recorded_at < now() - ($1 || ' days')::interval RETURNING 1`, [String(loc)]))[0]?.length ?? 0;
      out.loginHistory = (await em.query(`DELETE FROM login_history WHERE created_at < now() - ($1 || ' days')::interval RETURNING 1`, [String(audit)]))[0]?.length ?? 0;
      out.auditLogs = (await em.query(`DELETE FROM audit_logs WHERE created_at < now() - ($1 || ' days')::interval RETURNING 1`, [String(audit)]))[0]?.length ?? 0;
    });
    const photos: { id: string; storage_key: string }[] = await this.ds.query(
      `SELECT id, storage_key FROM attachments WHERE status <> 'PURGED' AND uploaded_at < now() - ($1 || ' days')::interval LIMIT 5000`, [String(photo)]);
    for (const p of photos) {
      try {
        await this.storage.delete(p.storage_key);
        await this.ds.query(`UPDATE attachments SET status = 'PURGED' WHERE id = $1`, [p.id]);
        out.photos++;
      } catch (e) { this.log.warn(`photo purge ${p.id}: ${(e as Error).message}`); }
    }
    if (out.locationLogs + out.loginHistory + out.auditLogs + out.photos > 0) {
      await this.ds.query(`INSERT INTO audit_logs (action, entity_type, entity_id, new_state, result, actor_username) VALUES ('RETENTION_PURGE', 'system', 'retention', $1, 'SUCCESS', 'system')`, [JSON.stringify(out)]);
    }
    return out;
  }
}
