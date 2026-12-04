import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomBytes } from 'crypto';
import { DataSource } from 'typeorm';
import { APP_CONFIG, AppConfig } from '../../config/configuration';
import { AlertsService } from '../../common/alerts/alerts.service';
import { AuditService } from '../../common/audit/audit.service';
import { AuthUser } from '../../common/auth/decorators';
import { encryptSecret } from '../../common/crypto';
import { AppException } from '../../common/errors';
import { point } from '../../common/geo';
import { SettingsService } from '../../common/settings/settings.service';
import { IntegrityService } from '../../common/integrity/integrity.service';
import { localDate, localToUtc, toMinutes } from '../../common/time';
import { Device, DeviceStatus, OfflineSessionAuthorization, RiskLevel, SessionStatus, WorkSession } from '../../database/entities';
import { FieldValidationService } from '../field-core/field-validation.service';
import { LocationDto, SignalsDto } from '../auth/auth.dto';

@Injectable()
export class SessionsService {
  constructor(
    private ds: DataSource, private jwt: JwtService, @Inject(APP_CONFIG) private cfg: AppConfig, private settings: SettingsService,
    private field: FieldValidationService, private alerts: AlertsService, private audit: AuditService, private integrity: IntegrityService,
  ) {}

  private async device(user: AuthUser) {
    if (user.client !== 'MOBILE' || !user.deviceId) throw new AppException('CLIENT_NOT_ALLOWED');
    const d = await this.ds.getRepository(Device).findOne({ where: { id: user.deviceId } });
    if (!d || d.status !== DeviceStatus.AUTHORIZED || d.userId !== user.id) throw new AppException('DEVICE_NOT_AUTHORIZED');
    return d;
  }

  /** Starting a session requires connectivity: it is validated server-side and issues the offline authorization. */
  async start(user: AuthUser, location: LocationDto, signals: SignalsDto | undefined, ip: string | null) {
    const device = await this.device(user);
    const maxAcc = await this.settings.get<number>('geo.max_accuracy_m');
    if (location.accuracyM === undefined || location.accuracyM > maxAcc) throw new AppException('LOCATION_ACCURACY_TOO_LOW', { accuracyM: location.accuracyM, maxAccuracyM: maxAcc });
    const now = new Date();
    const verdict = await this.integrity.verify(device.platform, signals?.integrityToken, user.id);
    const risk = await this.field.assessFix(user.id, { lat: location.lat, lng: location.lng, accuracyM: location.accuracyM, at: location.recordedAt ? new Date(location.recordedAt) : now },
      { isMocked: location.isMocked, isRooted: signals?.isRooted, isEmulator: signals?.isEmulator, developerMode: signals?.developerMode, integrityVerdict: verdict });
    if (risk.level !== RiskLevel.NORMAL) await this.field.recordSecurityEvent({ userId: user.id, deviceId: device.id, eventType: 'SESSION_START', risk, decision: risk.level === RiskLevel.RESTRICTED ? 'REJECTED' : 'ALLOWED', lat: location.lat, lng: location.lng });
    if (risk.level === RiskLevel.RESTRICTED) throw new AppException('LOCATION_RISK_RESTRICTED', { reasons: risk.reasons });
    const area = await this.field.checkArea(user.id, location.lat, location.lng);
    if (!area.assignedAreaIds.length) throw new AppException('NO_AREA_ASSIGNED');
    if (!area.inside) {
      void this.alerts.raise({ type: 'AREA_VIOLATION', subjectUserId: user.id, titleAr: 'محاولة بدء عمل خارج المنطقة', titleEn: 'Session start outside assigned area', message: `${user.username} ~${area.distanceToAreaM}m outside`, dedupeKey: `AREA_VIOLATION:SESSION:${user.id}` });
      throw new AppException('OUTSIDE_ASSIGNED_AREA', { distanceM: area.distanceToAreaM });
    }
    const el = await this.field.scheduleEligibility(user.id, now);
    if (!el.eligible) throw new AppException(el.reason === 'NO_ACTIVE_SCHEDULE' ? 'NO_ACTIVE_SCHEDULE' : 'OUTSIDE_WORKING_HOURS', el);

    const maxHours = await this.settings.get<number>('session.max_hours');
    const graceAfter = await this.settings.get<number>('schedule.grace_after_min');
    const windowEnd = el.window ? localToUtc(localDate(now), el.window.end) : null;
    const hardEnd = new Date(now.getTime() + maxHours * 3600_000);
    const expiresAt = windowEnd && toMinutes(el.window!.end) > 0 ? new Date(Math.min(hardEnd.getTime(), windowEnd.getTime() + graceAfter * 60_000)) : hardEnd;
    const [login] = await this.ds.query(`SELECT created_at FROM login_history WHERE user_id = $1 AND success ORDER BY created_at DESC LIMIT 1`, [user.id]);

    return this.ds.transaction(async (em) => {
      const prev = await em.getRepository(WorkSession).find({ where: { userId: user.id, status: SessionStatus.ACTIVE } });
      for (const p of prev) {
        await em.getRepository(WorkSession).update(p.id, { status: SessionStatus.ENDED, endedAt: now, endReason: 'RESTARTED' });
        await em.query(`UPDATE offline_session_authorizations SET revoked_at = now() WHERE session_id = $1 AND revoked_at IS NULL`, [p.id]);
      }
      const s = await em.getRepository(WorkSession).save({
        userId: user.id, deviceId: device.id, areaId: area.areaId!, status: SessionStatus.ACTIVE, loginTime: login?.created_at ?? null, startedAt: now,
        clientStartedAt: location.recordedAt ? new Date(location.recordedAt) : null, startLocation: point(location.lat, location.lng), startAccuracyM: location.accuracyM ?? null,
        expiresAt, riskLevel: risk.level, riskReasons: risk.reasons, lastLocationAt: now,
      });
      await em.query(`INSERT INTO location_logs (client_event_id, user_id, session_id, device_id, location, accuracy_m, is_mocked, source, recorded_at, received_at, inside_area, risk_level, risk_reasons)
        VALUES ($1,$2,$3,$4, ST_SetSRID(ST_MakePoint($5,$6),4326), $7,$8,'SESSION_START',$9,$9,true,$10,$11)`,
        [`session-start:${s.id}`, user.id, s.id, device.id, location.lng, location.lat, location.accuracyM ?? null, !!location.isMocked, now, risk.level, JSON.stringify(risk.reasons)]);
      const auth = await this.issueOfflineAuthorization(em, s);
      await this.audit.log({ actor: user, action: 'SESSION_STARTED', entityType: 'work_session', entityId: s.id, deviceId: device.deviceUid, ip, newState: { areaId: s.areaId, expiresAt, riskLevel: risk.level } }, em);
      return { session: this.view(s), offlineAuthorization: auth, tracking: await this.trackingConfig() };
    });
  }

  async trackingConfig() {
    return {
      intervalSeconds: await this.settings.get<number>('tracking.interval_seconds'),
      distanceFilterM: await this.settings.get<number>('tracking.distance_filter_m'),
      maxAccuracyM: await this.settings.get<number>('geo.max_accuracy_m'),
    };
  }

  private async issueOfflineAuthorization(em: import('typeorm').EntityManager, s: WorkSession) {
    const hours = await this.settings.get<number>('session.offline_validity_hours');
    const issuedAt = new Date();
    const expiresAt = new Date(Math.min(issuedAt.getTime() + hours * 3600_000, s.expiresAt.getTime()));
    const key = randomBytes(32);
    const a = await em.getRepository(OfflineSessionAuthorization).save({
      sessionId: s.id, userId: s.userId, deviceId: s.deviceId, issuedAt, expiresAt, signingKeyCiphertext: encryptSecret(key, this.cfg.dataEncryptionKey),
    });
    const token = await this.jwt.signAsync({ typ: 'offline', aid: a.id, sid: s.id, uid: s.userId, did: s.deviceId }, { secret: this.cfg.jwt.offlineSecret, expiresIn: Math.max(60, Math.floor((expiresAt.getTime() - issuedAt.getTime()) / 1000)) });
    return { id: a.id, token, signingKey: key.toString('base64'), issuedAt, expiresAt, chain: { genesis: 'GENESIS', nextSeq: 1 } };
  }

  /** Renews the offline authorization while online (new hash chain starting at GENESIS). */
  async renew(user: AuthUser, sessionId: string) {
    await this.device(user);
    const s = await this.ds.getRepository(WorkSession).findOne({ where: { id: sessionId } });
    if (!s || s.userId !== user.id || s.deviceId !== user.deviceId) throw new AppException('NOT_FOUND');
    if (s.status !== SessionStatus.ACTIVE || s.expiresAt < new Date()) throw new AppException('SESSION_NOT_ACTIVE');
    return this.ds.transaction(async (em) => ({ offlineAuthorization: await this.issueOfflineAuthorization(em, s), session: this.view(s) }));
  }

  async end(user: AuthUser, sessionId: string, location: LocationDto | undefined, reason = 'USER_ENDED') {
    const s = await this.ds.getRepository(WorkSession).findOne({ where: { id: sessionId } });
    if (!s || s.userId !== user.id) throw new AppException('NOT_FOUND');
    if (s.status !== SessionStatus.ACTIVE) return this.view(s);
    const now = new Date();
    await this.ds.transaction(async (em) => {
      await em.getRepository(WorkSession).update(s.id, { status: SessionStatus.ENDED, endedAt: now, endReason: reason });
      await em.query(`UPDATE offline_session_authorizations SET revoked_at = now() WHERE session_id = $1 AND revoked_at IS NULL`, [s.id]);
      if (location) {
        await em.query(`INSERT INTO location_logs (client_event_id, user_id, session_id, device_id, location, accuracy_m, source, recorded_at, received_at) VALUES ($1,$2,$3,$4, ST_SetSRID(ST_MakePoint($5,$6),4326), $7, 'SESSION_END', $8, $8)`,
          [`session-end:${s.id}`, user.id, s.id, s.deviceId, location.lng, location.lat, location.accuracyM ?? null, now]);
      }
      await this.audit.log({ actor: user, action: 'SESSION_ENDED', entityType: 'work_session', entityId: s.id, reason }, em);
    });
    return { ...this.view(s), status: SessionStatus.ENDED, endedAt: now, stopTracking: true };
  }

  async current(user: AuthUser) {
    const s = await this.ds.getRepository(WorkSession).findOne({ where: { userId: user.id, status: SessionStatus.ACTIVE } });
    if (!s) return null;
    if (s.expiresAt < new Date()) {
      await this.ds.getRepository(WorkSession).update(s.id, { status: SessionStatus.EXPIRED, endedAt: s.expiresAt, endReason: 'EXPIRED' });
      return null;
    }
    return this.view(s);
  }

  view(s: WorkSession) {
    return { id: s.id, status: s.status, areaId: s.areaId, deviceId: s.deviceId, loginTime: s.loginTime, startedAt: s.startedAt, expiresAt: s.expiresAt, endedAt: s.endedAt, endReason: s.endReason, riskLevel: s.riskLevel };
  }
}
