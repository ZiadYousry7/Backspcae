import { Body, Controller, Get, Injectable, Module, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { DataSource } from 'typeorm';
import { AuthUser, CurrentUser, RequirePermissions } from '../../common/auth/decorators';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/errors';
import { PageQuery, paged } from '../../common/pagination';
import { Approval, Device, DeviceStatus } from '../../database/entities';
import { AuthService } from '../auth/auth.service';

class DeviceQuery extends PageQuery {
  @ApiPropertyOptional() @IsOptional() @IsIn(['PENDING', 'AUTHORIZED', 'REVOKED', 'REJECTED']) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() userId?: string;
}
class ApprovalQuery extends PageQuery {
  @ApiPropertyOptional() @IsOptional() @IsString() type?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['PENDING', 'APPROVED', 'REJECTED']) status?: string;
}
class DecisionDto { @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) note?: string; }

@Injectable()
export class DevicesService {
  constructor(private ds: DataSource, private audit: AuditService, private auth: AuthService) {}

  async list(q: DeviceQuery) {
    const p: unknown[] = [];
    const w = ['TRUE'];
    if (q.status) { p.push(q.status); w.push(`d.status = $${p.length}`); }
    if (q.userId) { p.push(q.userId); w.push(`d.user_id = $${p.length}`); }
    if (q.search) { p.push(`%${q.search}%`); w.push(`(u.username ILIKE $${p.length} OR u.full_name_ar ILIKE $${p.length} OR d.model ILIKE $${p.length} OR d.device_uid ILIKE $${p.length})`); }
    const [{ count }] = await this.ds.query(`SELECT count(*)::int AS count FROM devices d JOIN users u ON u.id = d.user_id WHERE ${w.join(' AND ')}`, p);
    p.push(q.pageSize, (q.page - 1) * q.pageSize);
    const items = await this.ds.query(
      `SELECT d.id, d.device_uid AS "deviceUid", d.platform, d.model, d.os_version AS "osVersion", d.app_version AS "appVersion", d.status,
              d.attestation_status AS "attestationStatus", d.last_seen_at AS "lastSeenAt", d.authorized_at AS "authorizedAt", d.revoked_at AS "revokedAt",
              d.revoke_reason AS "revokeReason", d.created_at AS "createdAt", u.id AS "userId", u.username, u.full_name_ar AS "fullNameAr", u.full_name_en AS "fullNameEn", u.employee_id AS "employeeId"
         FROM devices d JOIN users u ON u.id = d.user_id WHERE ${w.join(' AND ')} ORDER BY d.created_at DESC LIMIT $${p.length - 1} OFFSET $${p.length}`, p);
    return paged(items, count, q);
  }

  /** Authorizing a new device replaces (revokes) the user's previously authorized device. */
  async authorize(id: string, actor: AuthUser, note?: string) {
    return this.ds.transaction(async (em) => {
      const d = await em.getRepository(Device).findOne({ where: { id } });
      if (!d) throw new AppException('NOT_FOUND');
      if (d.status === DeviceStatus.AUTHORIZED) return { id };
      const prev = await em.getRepository(Device).findOne({ where: { userId: d.userId, status: DeviceStatus.AUTHORIZED } });
      if (prev) {
        await em.getRepository(Device).update(prev.id, { status: DeviceStatus.REVOKED, revokedAt: new Date(), revokedBy: actor.id, revokeReason: 'Replaced by new authorized device' });
      }
      await em.getRepository(Device).update(id, { status: DeviceStatus.AUTHORIZED, authorizedAt: new Date(), authorizedBy: actor.id, revokedAt: null, revokeReason: null });
      await em.getRepository(Approval).update({ entityType: 'device', entityId: id, status: 'PENDING' }, { status: 'APPROVED', decidedBy: actor.id, decidedAt: new Date(), decisionNote: note ?? null });
      await this.audit.log({ actor, action: 'DEVICE_AUTHORIZED', entityType: 'device', entityId: id, previousState: { status: d.status, replacedDeviceId: prev?.id ?? null }, newState: { status: 'AUTHORIZED', userId: d.userId }, reason: note }, em);
      if (prev) await this.auth.revokeAll(d.userId, 'ADMIN');
      return { id, replacedDeviceId: prev?.id ?? null };
    });
  }

  async revoke(id: string, actor: AuthUser, status: DeviceStatus.REVOKED | DeviceStatus.REJECTED, note?: string) {
    const d = await this.ds.getRepository(Device).findOne({ where: { id } });
    if (!d) throw new AppException('NOT_FOUND');
    await this.ds.getRepository(Device).update(id, { status, revokedAt: new Date(), revokedBy: actor.id, revokeReason: note ?? null });
    await this.ds.getRepository(Approval).update({ entityType: 'device', entityId: id, status: 'PENDING' }, { status: 'REJECTED', decidedBy: actor.id, decidedAt: new Date(), decisionNote: note ?? null });
    if (d.status === DeviceStatus.AUTHORIZED) {
      await this.auth.revokeAll(d.userId, 'ADMIN');
      await this.ds.query(`UPDATE work_sessions SET status = 'REVOKED', ended_at = now(), end_reason = 'DEVICE_REVOKED' WHERE device_id = $1 AND status = 'ACTIVE'`, [id]);
      await this.ds.query(`UPDATE offline_session_authorizations SET revoked_at = now() WHERE device_id = $1 AND revoked_at IS NULL`, [id]);
    }
    await this.audit.log({ actor, action: status === DeviceStatus.REVOKED ? 'DEVICE_REVOKED' : 'DEVICE_REJECTED', entityType: 'device', entityId: id, previousState: { status: d.status }, newState: { status }, reason: note });
    return { id, status };
  }

  async approvals(q: ApprovalQuery) {
    const p: unknown[] = [];
    const w = ['TRUE'];
    if (q.type) { p.push(q.type); w.push(`a.type = $${p.length}`); }
    if (q.status) { p.push(q.status); w.push(`a.status = $${p.length}`); }
    const [{ count }] = await this.ds.query(`SELECT count(*)::int AS count FROM approvals a WHERE ${w.join(' AND ')}`, p);
    p.push(q.pageSize, (q.page - 1) * q.pageSize);
    const items = await this.ds.query(
      `SELECT a.*, u.username, u.full_name_ar AS "fullNameAr", u.full_name_en AS "fullNameEn", u.employee_id AS "employeeId"
         FROM approvals a JOIN users u ON u.id = a.requested_by WHERE ${w.join(' AND ')} ORDER BY a.created_at DESC LIMIT $${p.length - 1} OFFSET $${p.length}`, p);
    return paged(items, count, q);
  }
}

@ApiTags('devices') @ApiBearerAuth()
@Controller()
export class DevicesController {
  constructor(private devices: DevicesService) {}
  @Get('devices') @RequirePermissions('devices.manage') list(@Query() q: DeviceQuery) { return this.devices.list(q); }
  @Post('devices/:id/authorize') @RequirePermissions('devices.manage')
  authorize(@Param('id', ParseUUIDPipe) id: string, @Body() dto: DecisionDto, @CurrentUser() u: AuthUser) { return this.devices.authorize(id, u, dto.note); }
  @Post('devices/:id/revoke') @RequirePermissions('devices.manage')
  revoke(@Param('id', ParseUUIDPipe) id: string, @Body() dto: DecisionDto, @CurrentUser() u: AuthUser) { return this.devices.revoke(id, u, DeviceStatus.REVOKED, dto.note); }
  @Post('devices/:id/reject') @RequirePermissions('devices.manage')
  reject(@Param('id', ParseUUIDPipe) id: string, @Body() dto: DecisionDto, @CurrentUser() u: AuthUser) { return this.devices.revoke(id, u, DeviceStatus.REJECTED, dto.note); }
  @Get('approvals') @RequirePermissions('devices.manage') approvals(@Query() q: ApprovalQuery) { return this.devices.approvals(q); }
}

@Module({ controllers: [DevicesController], providers: [DevicesService] })
export class DevicesModule {}
