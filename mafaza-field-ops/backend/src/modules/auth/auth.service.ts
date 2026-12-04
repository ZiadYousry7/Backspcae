import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomBytes, randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { APP_CONFIG, AppConfig } from '../../config/configuration';
import { AppException } from '../../common/errors';
import { sha256Hex } from '../../common/crypto';
import { AuditService } from '../../common/audit/audit.service';
import { SettingsService } from '../../common/settings/settings.service';
import { AlertsService } from '../../common/alerts/alerts.service';
import { IntegrityService } from '../../common/integrity/integrity.service';
import { Approval, ApprovalType, Device, DeviceStatus, LoginHistory, RefreshToken, RiskLevel, User, UserStatus } from '../../database/entities';
import { FieldValidationService } from '../field-core/field-validation.service';
import { LoginDto } from './auth.dto';
import { hashPassword, passwordPolicyErrors, verifyPassword } from './password';
import { AuthGuard } from '../../common/auth/auth.guard';

interface Ctx { ip: string | null; userAgent: string | null }

const DUMMY_HASH = '$argon2id$v=19$m=19456,t=2,p=1$c29tZXNhbHRzb21lc2FsdA$0p5Hm0bS7Tt3a0yYQ1pR8xU7eBTSxW4b4qkqUQ1bJjA';

@Injectable()
export class AuthService {
  constructor(
    private ds: DataSource, private jwt: JwtService, @Inject(APP_CONFIG) private cfg: AppConfig,
    private audit: AuditService, private settings: SettingsService, private alerts: AlertsService,
    private field: FieldValidationService, private integrity: IntegrityService,
  ) {}

  async login(dto: LoginDto, ctx: Ctx) {
    const users = this.ds.getRepository(User);
    const user = await users.createQueryBuilder('u').addSelect('u.passwordHash').where('lower(u.username) = lower(:n)', { n: dto.username }).andWhere('u.deleted_at IS NULL').getOne();
    const hist: Partial<LoginHistory> = {
      userId: user?.id ?? null, usernameAttempted: dto.username.slice(0, 60), client: dto.client, ip: ctx.ip,
      deviceUid: dto.device?.deviceUid ?? null, latitude: dto.location?.lat ?? null, longitude: dto.location?.lng ?? null, accuracyM: dto.location?.accuracyM ?? null,
    };
    const fail = async (code: Parameters<typeof this.reject>[0], details?: unknown, extra: Partial<LoginHistory> = {}) => this.reject(code, { ...hist, ...extra }, user, ctx, details);

    if (!user) { await verifyPassword(DUMMY_HASH, dto.password); return fail('INVALID_CREDENTIALS'); }
    if (user.status === UserStatus.DISABLED) return fail('ACCOUNT_DISABLED');
    if (user.lockedUntil && user.lockedUntil > new Date()) return fail('ACCOUNT_LOCKED', { lockedUntil: user.lockedUntil });

    if (!(await verifyPassword(user.passwordHash, dto.password))) {
      const max = await this.settings.get<number>('auth.max_failed_attempts');
      const lockMin = await this.settings.get<number>('auth.lockout_minutes');
      const count = user.failedLoginCount + 1;
      await users.update(user.id, { failedLoginCount: count, lockedUntil: count >= max ? new Date(Date.now() + lockMin * 60000) : user.lockedUntil });
      if (count >= 3) void this.alerts.raise({ type: 'LOGIN_FAILED', subjectUserId: user.id, titleAr: 'محاولات دخول فاشلة متكررة', titleEn: 'Repeated failed logins', message: `${user.username}: ${count} failed attempts`, dedupeKey: `LOGIN_FAILED:${user.id}` });
      return fail(count >= max ? 'ACCOUNT_LOCKED' : 'INVALID_CREDENTIALS');
    }

    const perms = await this.permissionsOf(user.id);
    const needed = dto.client === 'MOBILE' ? 'mobile.access' : 'web.access';
    if (!perms.includes(needed)) return fail('CLIENT_NOT_ALLOWED');

    let device: Device | null = null;
    let riskLevel: RiskLevel = RiskLevel.NORMAL;
    let riskReasons: unknown = null;
    let areaId: string | null = null;
    if (dto.client === 'MOBILE') {
      device = await this.resolveDevice(user, dto, fail);
      // ---- geographic validation (server-side, never trusts the client) ----
      if (!dto.location) return fail('LOCATION_REQUIRED');
      const maxAcc = await this.settings.get<number>('geo.max_accuracy_m');
      if (dto.location.accuracyM === undefined || dto.location.accuracyM > maxAcc) return fail('LOCATION_ACCURACY_TOO_LOW', { accuracyM: dto.location.accuracyM, maxAccuracyM: maxAcc });
      const verdict = await this.integrity.verify(dto.device?.platform, dto.signals?.integrityToken, user.id);
      const fixAt = dto.location.recordedAt ? new Date(dto.location.recordedAt) : new Date();
      const risk = await this.field.assessFix(user.id, { lat: dto.location.lat, lng: dto.location.lng, accuracyM: dto.location.accuracyM, at: fixAt },
        { isMocked: dto.location.isMocked, isRooted: dto.signals?.isRooted, isEmulator: dto.signals?.isEmulator, developerMode: dto.signals?.developerMode, integrityVerdict: verdict });
      riskLevel = risk.level; riskReasons = risk.reasons;
      if (risk.level !== RiskLevel.NORMAL) {
        await this.field.recordSecurityEvent({ userId: user.id, deviceId: device.id, eventType: 'LOGIN', risk, decision: risk.level === RiskLevel.RESTRICTED ? 'REJECTED' : 'ALLOWED', lat: dto.location.lat, lng: dto.location.lng });
      }
      if (risk.level === RiskLevel.RESTRICTED) return fail('LOCATION_RISK_RESTRICTED', { reasons: risk.reasons }, { riskLevel, riskReasons });
      const area = await this.field.checkArea(user.id, dto.location.lat, dto.location.lng);
      if (!area.assignedAreaIds.length) return fail('NO_AREA_ASSIGNED');
      if (!area.inside) {
        void this.alerts.raise({ type: 'AREA_VIOLATION', subjectUserId: user.id, titleAr: 'محاولة دخول خارج المنطقة', titleEn: 'Login attempt outside assigned area', message: `${user.username} ~${area.distanceToAreaM}m outside area`, dedupeKey: `AREA_VIOLATION:LOGIN:${user.id}` });
        await this.field.recordSecurityEvent({ userId: user.id, deviceId: device.id, eventType: 'LOGIN_OUTSIDE_AREA', risk: { level: RiskLevel.WARNING, reasons: [{ code: 'OUTSIDE_AREA', level: 'WARNING', detail: `${area.distanceToAreaM}m` }] }, decision: 'REJECTED', lat: dto.location.lat, lng: dto.location.lng });
        return fail('OUTSIDE_ASSIGNED_AREA', { distanceM: area.distanceToAreaM }, { riskLevel, riskReasons });
      }
      areaId = area.areaId;
      // ---- schedule validation ----
      const el = await this.field.scheduleEligibility(user.id);
      if (!el.eligible) return fail(el.reason === 'NO_ACTIVE_SCHEDULE' ? 'NO_ACTIVE_SCHEDULE' : 'OUTSIDE_WORKING_HOURS', el, { riskLevel, riskReasons });
      await this.ds.getRepository(Device).update(device.id, {
        lastSeenAt: new Date(), appVersion: dto.device?.appVersion ?? device.appVersion, osVersion: dto.device?.osVersion ?? device.osVersion,
        pushToken: dto.device?.pushToken ?? device.pushToken, attestationStatus: verdict,
      });
    }

    await users.update(user.id, { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date(), status: UserStatus.ACTIVE });
    await this.ds.getRepository(LoginHistory).insert({ ...hist, success: true, riskLevel, riskReasons } as LoginHistory);
    await this.audit.log({ actor: user, action: 'LOGIN', entityType: 'user', entityId: user.id, deviceId: device?.deviceUid ?? null, ip: ctx.ip, userAgent: ctx.userAgent, newState: { client: dto.client, areaId, riskLevel } });
    void this.alerts.raise({ type: 'LOGIN_SUCCESS', subjectUserId: user.id, titleAr: 'تسجيل دخول', titleEn: 'Successful login', message: user.username, dedupeKey: `LOGIN_SUCCESS:${user.id}` });
    const tokens = await this.issueTokens(user, dto.client, device?.id ?? null, randomUUID(), ctx);
    return { ...tokens, loginTime: new Date().toISOString(), user: await this.profile(user.id), riskLevel, mustChangePassword: user.mustChangePassword };
  }

  private async resolveDevice(user: User, dto: LoginDto, fail: (c: any, d?: unknown) => Promise<never>): Promise<Device> {
    if (!dto.device) return fail('DEVICE_REQUIRED');
    const repo = this.ds.getRepository(Device);
    const authorized = await repo.findOne({ where: { userId: user.id, status: DeviceStatus.AUTHORIZED } });
    if (authorized && authorized.deviceUid === dto.device.deviceUid) return authorized;
    let mine = await repo.findOne({ where: { userId: user.id, deviceUid: dto.device.deviceUid } });
    if (mine?.status === DeviceStatus.REVOKED || mine?.status === DeviceStatus.REJECTED) return fail('DEVICE_REVOKED');
    if (!mine) {
      mine = await repo.save({ userId: user.id, deviceUid: dto.device.deviceUid, platform: dto.device.platform, model: dto.device.model ?? null,
        osVersion: dto.device.osVersion ?? null, appVersion: dto.device.appVersion ?? null, pushToken: dto.device.pushToken ?? null, status: DeviceStatus.PENDING });
      if (!authorized && (await this.settings.get<boolean>('device.auto_authorize_first_device'))) {
        await repo.update(mine.id, { status: DeviceStatus.AUTHORIZED, authorizedAt: new Date() });
        await this.audit.log({ actor: null, action: 'DEVICE_AUTO_AUTHORIZED', entityType: 'device', entityId: mine.id, newState: { userId: user.id } });
        return { ...mine, status: DeviceStatus.AUTHORIZED } as Device;
      }
      const type = authorized ? ApprovalType.DEVICE_CHANGE : ApprovalType.DEVICE_REGISTRATION;
      await this.ds.getRepository(Approval).save({ type, requestedBy: user.id, entityType: 'device', entityId: mine.id,
        payload: { deviceUid: mine.deviceUid, platform: mine.platform, model: mine.model, previousDeviceId: authorized?.id ?? null } });
      void this.alerts.raise({ type: 'DEVICE_CHANGE_REQUEST', subjectUserId: user.id, entityType: 'device', entityId: mine.id,
        titleAr: authorized ? 'طلب تغيير جهاز' : 'طلب تسجيل جهاز', titleEn: authorized ? 'Device change request' : 'Device registration request', message: `${user.username} - ${mine.model ?? mine.platform}` });
    }
    return fail(authorized ? 'DEVICE_NOT_AUTHORIZED' : 'DEVICE_PENDING_APPROVAL', { deviceId: mine.id });
  }

  private async reject(code: any, hist: Partial<LoginHistory>, user: User | null, ctx: Ctx, details?: unknown): Promise<never> {
    await this.ds.getRepository(LoginHistory).insert({ ...hist, success: false, failureReason: code } as LoginHistory);
    await this.audit.log({ actor: user ? { id: user.id, username: user.username } : null, action: 'LOGIN', entityType: 'user', entityId: user?.id ?? null, ip: ctx.ip, userAgent: ctx.userAgent, result: 'FAILURE', reason: code, deviceId: hist.deviceUid ?? null });
    throw new AppException(code, details);
  }

  async issueTokens(user: Pick<User, 'id' | 'username'>, client: 'WEB' | 'MOBILE', deviceId: string | null, familyId: string, ctx: Ctx) {
    const accessToken = await this.jwt.signAsync({ sub: user.id, typ: 'access', cl: client, did: deviceId ?? undefined, fam: familyId }, { expiresIn: this.cfg.jwt.accessTtl });
    const refreshToken = randomBytes(48).toString('base64url');
    const saved = await this.ds.getRepository(RefreshToken).save({
      userId: user.id, tokenHash: sha256Hex(refreshToken), familyId, deviceId, client,
      expiresAt: new Date(Date.now() + this.cfg.jwt.refreshTtlDays * 86400000), ip: ctx.ip, userAgent: ctx.userAgent,
    });
    return { accessToken, refreshToken, expiresIn: this.cfg.jwt.accessTtl, tokenId: saved.id };
  }

  /** Refresh-token rotation with reuse detection (a reused token revokes the whole family). */
  async refresh(token: string, ctx: Ctx) {
    const repo = this.ds.getRepository(RefreshToken);
    const rt = await repo.findOne({ where: { tokenHash: sha256Hex(token) } });
    if (!rt) throw new AppException('TOKEN_INVALID');
    if (rt.revokedAt) {
      if (rt.revokeReason === 'ROTATED') {
        await repo.createQueryBuilder().update().set({ revokedAt: new Date(), revokeReason: 'REUSE' }).where('family_id = :f AND revoked_at IS NULL', { f: rt.familyId }).execute();
        await repo.update({ familyId: rt.familyId, revokeReason: 'ROTATED' }, { revokeReason: 'REUSE' });
        await this.audit.log({ actor: { id: rt.userId, username: '' }, action: 'REFRESH_TOKEN_REUSE', entityType: 'user', entityId: rt.userId, ip: ctx.ip, result: 'DENIED', reason: 'family revoked' });
        throw new AppException('TOKEN_REUSED');
      }
      throw new AppException('TOKEN_INVALID');
    }
    if (rt.expiresAt < new Date()) throw new AppException('TOKEN_INVALID');
    const user = await this.ds.getRepository(User).findOne({ where: { id: rt.userId } });
    if (!user || user.status !== UserStatus.ACTIVE) throw new AppException('TOKEN_INVALID');
    if (rt.deviceId) {
      const d = await this.ds.getRepository(Device).findOne({ where: { id: rt.deviceId } });
      if (!d || d.status !== DeviceStatus.AUTHORIZED) throw new AppException('DEVICE_REVOKED');
    }
    const tokens = await this.issueTokens(user, rt.client, rt.deviceId, rt.familyId, ctx);
    await repo.update(rt.id, { revokedAt: new Date(), revokeReason: 'ROTATED', replacedById: tokens.tokenId });
    return tokens;
  }

  async logout(userId: string, familyId: string, ctx: Ctx) {
    await this.ds.getRepository(RefreshToken).createQueryBuilder().update().set({ revokedAt: new Date(), revokeReason: 'LOGOUT' })
      .where('family_id = :f AND (revoked_at IS NULL OR revoke_reason = :r)', { f: familyId, r: 'ROTATED' }).execute();
    // End any active work session for this user (tracking stops).
    await this.ds.query(`UPDATE work_sessions SET status = 'ENDED', ended_at = now(), end_reason = 'LOGOUT' WHERE user_id = $1 AND status = 'ACTIVE'`, [userId]);
    await this.ds.query(`UPDATE offline_session_authorizations SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`, [userId]);
    await this.audit.log({ actor: { id: userId, username: '' }, action: 'LOGOUT', entityType: 'user', entityId: userId, ip: ctx.ip });
    return { loggedOut: true };
  }

  /** Revokes every refresh token family of a user (disable, password reset, device revocation). */
  async revokeAll(userId: string, reason: 'ADMIN' | 'DISABLED') {
    await this.ds.getRepository(RefreshToken).createQueryBuilder().update().set({ revokedAt: new Date(), revokeReason: reason })
      .where('user_id = :u AND (revoked_at IS NULL OR revoke_reason = :r)', { u: userId, r: 'ROTATED' }).execute();
    AuthGuard.invalidate(userId);
  }

  async changePassword(userId: string, current: string, next: string) {
    const u = await this.ds.getRepository(User).createQueryBuilder('u').addSelect('u.passwordHash').where('u.id = :id', { id: userId }).getOneOrFail();
    if (!(await verifyPassword(u.passwordHash, current))) throw new AppException('INVALID_CREDENTIALS');
    const errs = passwordPolicyErrors(next, u.username);
    if (current === next) errs.push('new password must differ from the current one');
    if (errs.length) throw new AppException('VALIDATION_FAILED', errs);
    await this.ds.getRepository(User).update(userId, { passwordHash: await hashPassword(next), mustChangePassword: false });
    AuthGuard.invalidate(userId); // lift the "change temporary password" restriction immediately
    await this.audit.log({ actor: u, action: 'PASSWORD_CHANGED', entityType: 'user', entityId: userId });
    return { changed: true };
  }

  async permissionsOf(userId: string): Promise<string[]> {
    const rows: { code: string }[] = await this.ds.query(
      `SELECT DISTINCT p.code FROM user_roles ur JOIN role_permissions rp ON rp.role_id = ur.role_id JOIN permissions p ON p.id = rp.permission_id WHERE ur.user_id = $1 ORDER BY 1`, [userId]);
    return rows.map((r) => r.code);
  }

  async profile(userId: string) {
    const [u] = await this.ds.query(
      `SELECT u.id, u.employee_id AS "employeeId", u.username, u.full_name_ar AS "fullNameAr", u.full_name_en AS "fullNameEn", u.user_type AS "userType",
              u.preferred_language AS "preferredLanguage", u.email, u.phone, u.supervisor_id AS "supervisorId",
              s.full_name_ar AS "supervisorNameAr", s.full_name_en AS "supervisorNameEn"
         FROM users u LEFT JOIN users s ON s.id = u.supervisor_id WHERE u.id = $1`, [userId]);
    const areas = await this.ds.query(
      `SELECT a.id, a.code, a.name_ar AS "nameAr", a.name_en AS "nameEn", aa.assignment_role AS "role", ST_AsGeoJSON(a.boundary)::json AS boundary
         FROM area_assignments aa JOIN areas a ON a.id = aa.area_id WHERE aa.user_id = $1 AND aa.effective_to IS NULL AND a.deleted_at IS NULL`, [userId]);
    const roles = await this.ds.query(`SELECT r.code FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = $1`, [userId]);
    return { ...u, areas, roles: roles.map((r: { code: string }) => r.code), permissions: await this.permissionsOf(userId) };
  }
}
