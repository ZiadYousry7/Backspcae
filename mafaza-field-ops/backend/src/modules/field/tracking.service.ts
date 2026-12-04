import { Inject, Injectable, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { DataSource } from 'typeorm';
import { APP_CONFIG, AppConfig } from '../../config/configuration';
import { AlertsService } from '../../common/alerts/alerts.service';
import { AuditService } from '../../common/audit/audit.service';
import { AuthUser } from '../../common/auth/decorators';
import { AppException } from '../../common/errors';
import { RiskLevel } from '../../database/entities';
import { ScopeService } from '../../common/scope/scope.service';
import { SettingsService } from '../../common/settings/settings.service';
import { FieldValidationService } from '../field-core/field-validation.service';

export interface TrackPoint {
  clientEventId: string; lat: number; lng: number; accuracyM?: number; speedMps?: number; heading?: number; altitude?: number;
  isMocked?: boolean; recordedAt: string; source?: string; batteryLevel?: number;
}

/**
 * Continuous tracking during active sessions only. Sampling frequency depends on OS background limits; gaps are shown
 * as STALE / NO_DATA and are never treated as geographic violations by themselves.
 */
@Injectable()
export class TrackingService implements OnModuleDestroy {
  private redis: Redis | null = null;
  constructor(
    private ds: DataSource, private field: FieldValidationService, private alerts: AlertsService, private audit: AuditService,
    private scope: ScopeService, private settings: SettingsService, @Inject(APP_CONFIG) cfg: AppConfig,
  ) {
    if (cfg.redisUrl && process.env.DISABLE_QUEUES !== 'true') this.redis = new Redis(cfg.redisUrl, { lazyConnect: true, maxRetriesPerRequest: 1, enableOfflineQueue: false });
    this.redis?.connect().catch(() => { this.redis = null; });
  }
  onModuleDestroy() { this.redis?.disconnect(); }

  async ingest(user: AuthUser, sessionId: string, points: TrackPoint[], telemetry: { pendingSyncCount?: number; appState?: string }) {
    const [s] = await this.ds.query(`SELECT id, user_id, device_id, status, started_at, ended_at, expires_at FROM work_sessions WHERE id = $1`, [sessionId]);
    if (!s || s.user_id !== user.id || s.device_id !== user.deviceId) throw new AppException('SESSION_REQUIRED');
    const end: Date = s.ended_at ?? s.expires_at;
    const now = new Date();
    let accepted = 0, duplicates = 0, rejected = 0;
    const sorted = [...points].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt)).slice(0, 500);
    let lastInside: boolean | null = (await this.ds.query(`SELECT inside_area FROM location_logs WHERE session_id = $1 AND inside_area IS NOT NULL ORDER BY recorded_at DESC LIMIT 1`, [sessionId]))[0]?.inside_area ?? true;
    let last: TrackPoint | null = null;
    for (const p of sorted) {
      const at = new Date(p.recordedAt);
      if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng) || Number.isNaN(at.getTime())) { rejected++; continue; }
      // Tracking must stop after logout / expiry: points after the session end are refused.
      if (at.getTime() > end.getTime() + 60_000 || at.getTime() < new Date(s.started_at).getTime() - 60_000) { rejected++; continue; }
      const dup = await this.ds.query(`SELECT 1 FROM location_logs WHERE client_event_id = $1`, [p.clientEventId]);
      if (dup.length) { duplicates++; continue; }
      const area = await this.field.checkArea(user.id, p.lat, p.lng, at);
      const risk = await this.field.assessFix(user.id, { lat: p.lat, lng: p.lng, accuracyM: p.accuracyM ?? null, at }, { isMocked: p.isMocked }, { offline: now.getTime() - at.getTime() > 120_000, serverNow: now });
      await this.ds.query(
        `INSERT INTO location_logs (client_event_id, user_id, session_id, device_id, location, accuracy_m, speed_mps, heading, altitude, is_mocked, source, recorded_at, received_at, inside_area, risk_level, risk_reasons, battery_level)
         VALUES ($1,$2,$3,$4, ST_SetSRID(ST_MakePoint($5,$6),4326), $7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) ON CONFLICT (client_event_id) DO NOTHING`,
        [p.clientEventId, user.id, sessionId, user.deviceId, p.lng, p.lat, p.accuracyM ?? null, p.speedMps ?? null, p.heading ?? null, p.altitude ?? null, !!p.isMocked,
          (p.source ?? 'PERIODIC').slice(0, 15), at, now, area.inside, risk.level, JSON.stringify(risk.reasons.filter((r) => r.level !== RiskLevel.NORMAL)), p.batteryLevel ?? null]);
      accepted++;
      // Event-based recording of boundary violations (inside -> outside transitions).
      if (lastInside && !area.inside) {
        await this.field.recordSecurityEvent({ userId: user.id, deviceId: user.deviceId, sessionId, eventType: 'AREA_EXIT', risk: { level: RiskLevel.WARNING, reasons: [{ code: 'LEFT_ASSIGNED_AREA', level: RiskLevel.WARNING, detail: `${area.distanceToAreaM}m outside` }] }, decision: 'RECORDED', lat: p.lat, lng: p.lng });
        void this.alerts.raise({ type: 'AREA_VIOLATION', subjectUserId: user.id, titleAr: 'خروج من المنطقة المخصصة', titleEn: 'Coordinator left assigned area', message: `${user.username}: ${area.distanceToAreaM}m outside`, dedupeKey: `AREA_EXIT:${user.id}` });
      }
      if (risk.level === RiskLevel.SUSPICIOUS || risk.level === RiskLevel.RESTRICTED) {
        await this.field.recordSecurityEvent({ userId: user.id, deviceId: user.deviceId, sessionId, eventType: 'TRACKING', risk, decision: 'RECORDED', lat: p.lat, lng: p.lng });
      }
      lastInside = area.inside;
      last = p;
    }
    await this.ds.query(`UPDATE work_sessions SET last_heartbeat_at = now(), pending_sync_count = COALESCE($2, pending_sync_count), app_state = COALESCE($3, app_state)
                         ${last ? ', last_location_at = GREATEST(COALESCE(last_location_at, $4), $4)' : ''} WHERE id = $1`,
      last ? [sessionId, telemetry.pendingSyncCount ?? null, telemetry.appState?.slice(0, 20) ?? null, new Date(last.recordedAt)] : [sessionId, telemetry.pendingSyncCount ?? null, telemetry.appState?.slice(0, 20) ?? null]);
    if (last && this.redis) await this.redis.set(`mfo:last:${user.id}`, JSON.stringify({ lat: last.lat, lng: last.lng, accuracyM: last.accuracyM, recordedAt: last.recordedAt }), 'EX', 86400).catch(() => undefined);
    const active = s.status === 'ACTIVE' && new Date(s.expires_at) > now;
    return {
      accepted, duplicates, rejected, sessionStatus: active ? 'ACTIVE' : s.status === 'ACTIVE' ? 'EXPIRED' : s.status, stopTracking: !active,
      serverTime: now.toISOString(), intervalSeconds: await this.settings.get<number>('tracking.interval_seconds'),
    };
  }

  async live(actor: AuthUser, q: { areaId?: string; supervisorId?: string; coordinatorId?: string; status?: string }) {
    const p: unknown[] = [];
    const w = [`u.user_type = 'COORDINATOR'`, `u.deleted_at IS NULL`, await this.scope.sqlFilter(actor, 'u.id', p)];
    if (q.coordinatorId) { p.push(q.coordinatorId); w.push(`u.id = $${p.length}`); }
    if (q.supervisorId) { p.push(q.supervisorId); w.push(`u.supervisor_id = $${p.length}`); }
    if (q.areaId) { p.push(q.areaId); w.push(`aa.area_id = $${p.length}`); }
    const staleMin = await this.settings.get<number>('tracking.stale_after_minutes');
    const rows = await this.ds.query(
      `SELECT u.id, u.employee_id AS "employeeId", u.full_name_ar AS "fullNameAr", u.full_name_en AS "fullNameEn", u.supervisor_id AS "supervisorId",
              sup.full_name_ar AS "supervisorNameAr", aa.area_id AS "areaId", a.name_ar AS "areaNameAr", a.name_en AS "areaNameEn",
              ws.id AS "sessionId", ws.status AS "sessionStatus", ws.started_at AS "sessionStartedAt", ws.expires_at AS "sessionExpiresAt",
              ws.pending_sync_count AS "pendingSyncCount", ws.last_sync_at AS "lastSyncAt", ws.app_state AS "appState",
              l.lat, l.lng, l.accuracy_m AS "accuracyM", l.recorded_at AS "lastUpdateAt", l.inside_area AS "insideArea", l.risk_level AS "riskLevel", l.battery_level AS "batteryLevel",
              v.branch_id AS "currentBranchId", b.name_ar AS "currentBranchNameAr", b.name_en AS "currentBranchNameEn", v.verification_status AS "currentVisitVerification"
         FROM users u
         LEFT JOIN users sup ON sup.id = u.supervisor_id
         LEFT JOIN area_assignments aa ON aa.user_id = u.id AND aa.effective_to IS NULL AND aa.assignment_role = 'COORDINATOR'
         LEFT JOIN areas a ON a.id = aa.area_id
         LEFT JOIN LATERAL (SELECT * FROM work_sessions x WHERE x.user_id = u.id ORDER BY x.started_at DESC LIMIT 1) ws ON true
         LEFT JOIN LATERAL (SELECT ST_Y(location) AS lat, ST_X(location) AS lng, accuracy_m, recorded_at, inside_area, risk_level, battery_level FROM location_logs ll
                             WHERE ll.user_id = u.id AND ll.recorded_at > now() - interval '24 hours' ORDER BY ll.recorded_at DESC LIMIT 1) l ON true
         LEFT JOIN LATERAL (SELECT branch_id, verification_status FROM visits vv WHERE vv.coordinator_id = u.id AND vv.status = 'IN_PROGRESS' ORDER BY started_at DESC LIMIT 1) v ON true
         LEFT JOIN branches b ON b.id = v.branch_id
        WHERE ${w.join(' AND ')} ORDER BY u.full_name_ar`, p);
    const now = Date.now();
    const out = rows.map((r: any) => {
      const active = r.sessionStatus === 'ACTIVE' && new Date(r.sessionExpiresAt).getTime() > now;
      const ageMin = r.lastUpdateAt ? (now - new Date(r.lastUpdateAt).getTime()) / 60000 : null;
      const trackingStatus = !active ? 'NOT_WORKING' : ageMin === null ? 'NO_DATA' : ageMin > staleMin ? 'STALE' : 'LIVE';
      return { ...r, workStatus: active ? (r.currentBranchId ? 'IN_VISIT' : 'ACTIVE') : 'OFF', trackingStatus, isStale: ageMin !== null && ageMin > staleMin, minutesSinceUpdate: ageMin === null ? null : Math.round(ageMin) };
    }).filter((r: any) => !q.status || r.trackingStatus === q.status || r.workStatus === q.status);
    await this.audit.logThrottled(`live:${actor.id}`, 5 * 60_000, { actor, action: 'TRACKING_LIVE_VIEWED', entityType: 'tracking', newState: { filters: q, count: out.length } });
    return { staleAfterMinutes: staleMin, generatedAt: new Date().toISOString(), coordinators: out };
  }

  async history(actor: AuthUser, userId: string, from: string, to: string) {
    await this.scope.assertCoordinator(actor, userId);
    const f = new Date(from), t = new Date(to);
    if (Number.isNaN(f.getTime()) || Number.isNaN(t.getTime()) || t <= f) throw new AppException('VALIDATION_FAILED', { range: 'invalid from/to' });
    if (t.getTime() - f.getTime() > 7 * 86400_000) throw new AppException('VALIDATION_FAILED', { range: 'max 7 days' });
    const points = await this.ds.query(
      `SELECT ST_Y(location) AS lat, ST_X(location) AS lng, accuracy_m AS "accuracyM", speed_mps AS "speedMps", source, recorded_at AS "recordedAt", received_at AS "receivedAt",
              inside_area AS "insideArea", risk_level AS "riskLevel", is_mocked AS "isMocked" FROM location_logs WHERE user_id = $1 AND recorded_at BETWEEN $2 AND $3 ORDER BY recorded_at LIMIT 20000`, [userId, f, t]);
    const visits = await this.ds.query(
      `SELECT v.id, b.name_ar AS "branchNameAr", b.name_en AS "branchNameEn", ST_Y(b.location) AS lat, ST_X(b.location) AS lng, v.started_at AS "startedAt", v.completed_at AS "completedAt", v.status
         FROM visits v JOIN branches b ON b.id = v.branch_id WHERE v.coordinator_id = $1 AND v.started_at BETWEEN $2 AND $3 ORDER BY v.started_at`, [userId, f, t]);
    const sessions = await this.ds.query(`SELECT id, status, started_at AS "startedAt", ended_at AS "endedAt", end_reason AS "endReason" FROM work_sessions WHERE user_id = $1 AND started_at <= $3 AND COALESCE(ended_at, expires_at) >= $2 ORDER BY started_at`, [userId, f, t]);
    await this.audit.log({ actor, action: 'TRACKING_HISTORY_VIEWED', entityType: 'user', entityId: userId, newState: { from, to, points: points.length } });
    return { userId, from, to, points, visits, sessions };
  }
}
