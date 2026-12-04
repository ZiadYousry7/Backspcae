import { Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { DataSource, EntityManager, IsNull } from 'typeorm';
import { AppException } from '../../common/errors';
import { AuditService } from '../../common/audit/audit.service';
import { ScopeService } from '../../common/scope/scope.service';
import { AuthUser } from '../../common/auth/decorators';
import { AuthGuard } from '../../common/auth/auth.guard';
import { paged, sortClause } from '../../common/pagination';
import { AreaAssignment, AssignmentRole, Role, User, UserRole, UserStatus, UserType } from '../../database/entities';
import { AuthService } from '../auth/auth.service';
import { hashPassword, passwordPolicyErrors } from '../auth/password';
import { AssignAreaDto, CreateUserDto, UpdateUserDto, UserQuery } from './users.dto';

const PUBLIC_COLS = `u.id, u.employee_id AS "employeeId", u.username, u.full_name_ar AS "fullNameAr", u.full_name_en AS "fullNameEn",
  u.email, u.phone, u.status, u.user_type AS "userType", u.supervisor_id AS "supervisorId", u.last_login_at AS "lastLoginAt",
  u.locked_until AS "lockedUntil", u.failed_login_count AS "failedLoginCount", u.created_at AS "createdAt", u.preferred_language AS "preferredLanguage"`;

export function generatePassword(): string {
  return `Mf-${randomBytes(9).toString('base64url')}7`;
}

@Injectable()
export class UsersService {
  constructor(private ds: DataSource, private audit: AuditService, private scope: ScopeService, private auth: AuthService) {}

  async list(q: UserQuery, actor: AuthUser) {
    const params: unknown[] = [];
    const where = ['u.deleted_at IS NULL'];
    const ids = await this.scope.coordinatorIds(actor);
    if (ids) { params.push([...ids, actor.id]); where.push(`u.id = ANY($${params.length}::uuid[])`); }
    if (q.userType) { params.push(q.userType); where.push(`u.user_type = $${params.length}`); }
    if (q.status) { params.push(q.status); where.push(`u.status = $${params.length}`); }
    if (q.supervisorId) { params.push(q.supervisorId); where.push(`u.supervisor_id = $${params.length}`); }
    if (q.areaId) { params.push(q.areaId); where.push(`EXISTS (SELECT 1 FROM area_assignments x WHERE x.user_id = u.id AND x.area_id = $${params.length} AND x.effective_to IS NULL)`); }
    if (q.search) { params.push(`%${q.search}%`); where.push(`(u.username ILIKE $${params.length} OR u.employee_id ILIKE $${params.length} OR u.full_name_ar ILIKE $${params.length} OR u.full_name_en ILIKE $${params.length})`); }
    const [col, dir] = sortClause(q, { name: 'u.full_name_ar', username: 'u.username', employeeId: 'u.employee_id', createdAt: 'u.created_at', lastLoginAt: 'u.last_login_at' }, 'u.created_at');
    const w = where.join(' AND ');
    const [{ count }] = await this.ds.query(`SELECT count(*)::int AS count FROM users u WHERE ${w}`, params);
    params.push(q.pageSize, (q.page - 1) * q.pageSize);
    const items = await this.ds.query(
      `SELECT ${PUBLIC_COLS}, s.full_name_ar AS "supervisorNameAr", s.full_name_en AS "supervisorNameEn",
              (SELECT string_agg(r.code, ',') FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id) AS roles,
              (SELECT json_agg(json_build_object('id', a.id, 'code', a.code, 'nameAr', a.name_ar, 'nameEn', a.name_en, 'role', aa.assignment_role))
                 FROM area_assignments aa JOIN areas a ON a.id = aa.area_id WHERE aa.user_id = u.id AND aa.effective_to IS NULL) AS areas,
              (SELECT json_build_object('id', d.id, 'model', d.model, 'platform', d.platform, 'lastSeenAt', d.last_seen_at)
                 FROM devices d WHERE d.user_id = u.id AND d.status = 'AUTHORIZED' LIMIT 1) AS device,
              (SELECT status FROM work_sessions ws WHERE ws.user_id = u.id ORDER BY started_at DESC LIMIT 1) AS "lastSessionStatus"
         FROM users u LEFT JOIN users s ON s.id = u.supervisor_id
        WHERE ${w} ORDER BY ${col} ${dir} LIMIT $${params.length - 1} OFFSET $${params.length}`, params);
    return paged(items, count, q);
  }

  async get(id: string, actor: AuthUser) {
    if (id !== actor.id) await this.scope.assertCoordinator(actor, id).catch(async (e) => { if (!actor.permissions.has('users.update')) throw e; });
    const [u] = await this.ds.query(`SELECT ${PUBLIC_COLS}, u.must_change_password AS "mustChangePassword" FROM users u WHERE u.id = $1 AND u.deleted_at IS NULL`, [id]);
    if (!u) throw new AppException('NOT_FOUND');
    const roles = await this.ds.query(`SELECT r.id, r.code, r.name_ar AS "nameAr", r.name_en AS "nameEn" FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = $1`, [id]);
    const assignments = await this.ds.query(
      `SELECT aa.id, aa.area_id AS "areaId", a.code, a.name_ar AS "nameAr", a.name_en AS "nameEn", aa.assignment_role AS role, aa.effective_from AS "effectiveFrom", aa.effective_to AS "effectiveTo"
         FROM area_assignments aa JOIN areas a ON a.id = aa.area_id WHERE aa.user_id = $1 ORDER BY aa.effective_from DESC`, [id]);
    const devices = await this.ds.query(`SELECT id, device_uid AS "deviceUid", platform, model, os_version AS "osVersion", app_version AS "appVersion", status, attestation_status AS "attestationStatus", last_seen_at AS "lastSeenAt", authorized_at AS "authorizedAt", revoked_at AS "revokedAt" FROM devices WHERE user_id = $1 ORDER BY created_at DESC`, [id]);
    const [supervisor] = u.supervisorId ? await this.ds.query(`SELECT id, full_name_ar AS "fullNameAr", full_name_en AS "fullNameEn" FROM users WHERE id = $1`, [u.supervisorId]) : [null];
    return { ...u, roles, assignments, devices, supervisor };
  }

  async create(dto: CreateUserDto, actor: AuthUser) {
    const password = dto.password ?? generatePassword();
    const errs = passwordPolicyErrors(password, dto.username);
    if (errs.length) throw new AppException('VALIDATION_FAILED', errs);
    return this.ds.transaction(async (em) => {
      const exists = await em.query(`SELECT 1 FROM users WHERE lower(username) = lower($1) OR employee_id = $2`, [dto.username, dto.employeeId]);
      if (exists.length) throw new AppException('CONFLICT', { field: 'username/employeeId' });
      if (dto.supervisorId) await this.assertSupervisor(em, dto.supervisorId);
      const user = await em.getRepository(User).save({
        employeeId: dto.employeeId, username: dto.username, fullNameAr: dto.fullNameAr, fullNameEn: dto.fullNameEn ?? null,
        email: dto.email ?? null, phone: dto.phone ?? null, userType: dto.userType as UserType, passwordHash: await hashPassword(password),
        supervisorId: dto.supervisorId ?? null, mustChangePassword: !dto.password, preferredLanguage: dto.preferredLanguage ?? 'ar', createdBy: actor.id,
      });
      await this.setRoles(em, user.id, dto.roles ?? [dto.userType]);
      if (dto.areaId) await this.assignArea(em, user.id, { areaId: dto.areaId, role: dto.userType === 'SUPERVISOR' ? 'SUPERVISOR' : 'COORDINATOR' }, actor);
      await this.audit.log({ actor, action: 'USER_CREATED', entityType: 'user', entityId: user.id, newState: { ...dto, password: undefined } }, em);
      return { id: user.id, temporaryPassword: dto.password ? undefined : password };
    });
  }

  async update(id: string, dto: UpdateUserDto, actor: AuthUser) {
    return this.ds.transaction(async (em) => {
      const before = await em.getRepository(User).findOne({ where: { id } });
      if (!before) throw new AppException('NOT_FOUND');
      if (dto.supervisorId) await this.assertSupervisor(em, dto.supervisorId);
      const { roles, ...fields } = dto;
      if (Object.keys(fields).length) await em.getRepository(User).update(id, fields as Partial<User>);
      if (roles) {
        if (id === actor.id) throw new AppException('FORBIDDEN', { reason: 'cannot change own roles' });
        if (!actor.permissions.has('roles.manage')) throw new AppException('FORBIDDEN', { missing: ['roles.manage'] });
        await this.setRoles(em, id, roles);
      }
      await this.audit.log({ actor, action: 'USER_UPDATED', entityType: 'user', entityId: id, previousState: { fullNameAr: before.fullNameAr, supervisorId: before.supervisorId, email: before.email }, newState: dto }, em);
      AuthGuard.invalidate(id);
      return { id };
    });
  }

  async setStatus(id: string, status: UserStatus, actor: AuthUser, reason?: string) {
    if (id === actor.id) throw new AppException('FORBIDDEN', { reason: 'cannot change own status' });
    const u = await this.ds.getRepository(User).findOne({ where: { id } });
    if (!u) throw new AppException('NOT_FOUND');
    await this.ds.getRepository(User).update(id, { status, failedLoginCount: 0, lockedUntil: null });
    if (status === UserStatus.DISABLED) {
      await this.auth.revokeAll(id, 'DISABLED');
      await this.ds.query(`UPDATE work_sessions SET status = 'REVOKED', ended_at = now(), end_reason = 'ACCOUNT_DISABLED' WHERE user_id = $1 AND status = 'ACTIVE'`, [id]);
      await this.ds.query(`UPDATE offline_session_authorizations SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`, [id]);
    }
    AuthGuard.invalidate(id);
    await this.audit.log({ actor, action: status === UserStatus.DISABLED ? 'USER_DISABLED' : 'USER_ENABLED', entityType: 'user', entityId: id, previousState: { status: u.status }, newState: { status }, reason });
    return { id, status };
  }

  async resetPassword(id: string, actor: AuthUser, password?: string) {
    const pwd = password ?? generatePassword();
    const errs = passwordPolicyErrors(pwd);
    if (errs.length) throw new AppException('VALIDATION_FAILED', errs);
    const res = await this.ds.getRepository(User).update(id, { passwordHash: await hashPassword(pwd), mustChangePassword: true, failedLoginCount: 0, lockedUntil: null });
    if (!res.affected) throw new AppException('NOT_FOUND');
    await this.auth.revokeAll(id, 'ADMIN');
    await this.audit.log({ actor, action: 'PASSWORD_RESET', entityType: 'user', entityId: id });
    return { id, temporaryPassword: password ? undefined : pwd };
  }

  async assignArea(em: EntityManager | null, userId: string, dto: AssignAreaDto, actor: AuthUser) {
    const run = async (m: EntityManager) => {
      const role = (dto.role ?? 'COORDINATOR') as AssignmentRole;
      const area = await m.query(`SELECT id FROM areas WHERE id = $1 AND deleted_at IS NULL`, [dto.areaId]);
      if (!area.length) throw new AppException('NOT_FOUND', { entity: 'area' });
      const current = await m.getRepository(AreaAssignment).find({ where: { userId, assignmentRole: role, effectiveTo: IsNull() } });
      if (current.some((c) => c.areaId === dto.areaId)) throw new AppException('DUPLICATE_ASSIGNMENT');
      const now = new Date();
      // Coordinators have exactly one current area; previous assignment is closed (history preserved).
      if (role === AssignmentRole.COORDINATOR || !dto.additive) {
        for (const c of current) await m.getRepository(AreaAssignment).update(c.id, { effectiveTo: now });
      }
      const a = await m.getRepository(AreaAssignment).save({ areaId: dto.areaId, userId, assignmentRole: role, effectiveFrom: now, assignedBy: actor.id });
      await this.audit.log({ actor, action: 'AREA_ASSIGNED', entityType: 'user', entityId: userId, previousState: current.map((c) => c.areaId), newState: { areaId: dto.areaId, role } }, m);
      return a;
    };
    return em ? run(em) : this.ds.transaction(run);
  }

  async unassignArea(assignmentId: string, actor: AuthUser) {
    const a = await this.ds.getRepository(AreaAssignment).findOne({ where: { id: assignmentId } });
    if (!a || a.effectiveTo) throw new AppException('NOT_FOUND');
    await this.ds.getRepository(AreaAssignment).update(a.id, { effectiveTo: new Date() });
    await this.audit.log({ actor, action: 'AREA_UNASSIGNED', entityType: 'user', entityId: a.userId, previousState: { areaId: a.areaId } });
    return { id: a.id };
  }

  async loginHistory(id: string, actor: AuthUser) {
    await this.scope.assertCoordinator(actor, id).catch((e) => { if (!actor.permissions.has('users.update')) throw e; });
    return this.ds.query(`SELECT id, success, failure_reason AS "failureReason", client, ip, device_uid AS "deviceUid", latitude, longitude, accuracy_m AS "accuracyM", risk_level AS "riskLevel", created_at AS "createdAt" FROM login_history WHERE user_id = $1 ORDER BY created_at DESC LIMIT 200`, [id]);
  }

  async supervisors() {
    return this.ds.query(`SELECT u.id, u.full_name_ar AS "fullNameAr", u.full_name_en AS "fullNameEn", u.employee_id AS "employeeId" FROM users u WHERE u.user_type IN ('SUPERVISOR','ADMIN') AND u.status = 'ACTIVE' AND u.deleted_at IS NULL ORDER BY u.full_name_ar`);
  }

  private async setRoles(em: EntityManager, userId: string, codes: string[]) {
    const roles = await em.getRepository(Role).createQueryBuilder('r').where('r.code IN (:...codes)', { codes }).getMany();
    if (roles.length !== new Set(codes).size) throw new AppException('VALIDATION_FAILED', { roles: 'unknown role code' });
    await em.getRepository(UserRole).delete({ userId });
    await em.getRepository(UserRole).insert(roles.map((r) => ({ userId, roleId: r.id })));
  }

  private async assertSupervisor(em: EntityManager, id: string) {
    const s = await em.query(`SELECT 1 FROM users WHERE id = $1 AND user_type IN ('SUPERVISOR','ADMIN') AND deleted_at IS NULL`, [id]);
    if (!s.length) throw new AppException('VALIDATION_FAILED', { supervisorId: 'not a supervisor' });
  }
}
