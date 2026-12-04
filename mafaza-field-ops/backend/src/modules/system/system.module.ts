import { Body, Controller, Get, Injectable, Module, Param, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsDateString, IsDefined, IsOptional, IsString, IsUUID } from 'class-validator';
import { DataSource } from 'typeorm';
import { AuthUser, CurrentUser, RequirePermissions } from '../../common/auth/decorators';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/errors';
import { PageQuery, paged } from '../../common/pagination';
import { SettingsService } from '../../common/settings/settings.service';
import { DEFAULT_SETTINGS } from '../../common/settings/default-settings';
import { SystemSetting } from '../../database/entities';

class SettingDto { @ApiProperty() @IsDefined() value: unknown; }
class AuditQuery extends PageQuery {
  @ApiPropertyOptional() @IsOptional() @IsUUID() actorId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() action?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() entityType?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() entityId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() result?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() to?: string;
}

@Injectable()
export class SystemService {
  constructor(private ds: DataSource, private audit: AuditService, private settings: SettingsService) {}

  async listSettings() {
    const map = await this.settings.all();
    const rows = await this.ds.getRepository(SystemSetting).find();
    const meta = new Map(rows.map((r) => [r.key, r]));
    return Object.entries(DEFAULT_SETTINGS).map(([key, d]) => ({
      key, value: map.get(key), defaultValue: d.value, category: d.category, description: d.description,
      updatedAt: meta.get(key)?.updatedAt ?? null, updatedBy: meta.get(key)?.updatedBy ?? null,
    }));
  }

  async setSetting(key: string, value: unknown, actor: AuthUser) {
    const def = DEFAULT_SETTINGS[key];
    if (!def) throw new AppException('NOT_FOUND', { key });
    if (typeof def.value !== typeof value || Array.isArray(def.value) !== Array.isArray(value)) throw new AppException('VALIDATION_FAILED', { value: `expected ${typeof def.value}` });
    if (typeof value === 'number' && (!Number.isFinite(value) || value < 0)) throw new AppException('VALIDATION_FAILED', { value: 'must be a non-negative number' });
    const before = await this.settings.get(key);
    await this.ds.getRepository(SystemSetting).save({ key, value, category: def.category, description: def.description, updatedBy: actor.id });
    this.settings.invalidate();
    await this.audit.log({ actor, action: 'SETTING_UPDATED', entityType: 'setting', entityId: key, previousState: { value: before }, newState: { value } });
    return { key, value };
  }

  async auditLogs(q: AuditQuery) {
    const p: unknown[] = [];
    const w = ['TRUE'];
    const add = (sql: string, v: unknown) => { p.push(v); w.push(sql.replace('?', `$${p.length}`)); };
    if (q.actorId) add('a.actor_id = ?', q.actorId);
    if (q.action) add('a.action = ?', q.action);
    if (q.entityType) add('a.entity_type = ?', q.entityType);
    if (q.entityId) add('a.entity_id = ?', q.entityId);
    if (q.result) add('a.result = ?', q.result);
    if (q.from) add('a.created_at >= ?', q.from);
    if (q.to) add('a.created_at <= ?', q.to);
    if (q.search) {
      p.push(`%${q.search}%`);
      const n = p.length;
      w.push(`(a.action ILIKE $${n} OR a.actor_username ILIKE $${n} OR a.reason ILIKE $${n})`);
    }
    const fixed = w.join(' AND ');
    const [{ count }] = await this.ds.query(`SELECT count(*)::int AS count FROM audit_logs a WHERE ${fixed}`, p);
    p.push(q.pageSize, (q.page - 1) * q.pageSize);
    const items = await this.ds.query(
      `SELECT a.id, a.actor_id AS "actorId", COALESCE(u.full_name_ar, a.actor_username) AS "actorName", a.actor_username AS "actorUsername", a.action, a.entity_type AS "entityType",
              a.entity_id AS "entityId", a.previous_state AS "previousState", a.new_state AS "newState", a.device_id AS "deviceId", a.ip, a.result, a.reason, a.created_at AS "createdAt"
         FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_id WHERE ${fixed} ORDER BY a.created_at DESC LIMIT $${p.length - 1} OFFSET $${p.length}`, p);
    return paged(items, count, q);
  }

  async auditActions() {
    return (await this.ds.query(`SELECT DISTINCT action FROM audit_logs ORDER BY 1`)).map((r: { action: string }) => r.action);
  }
}

@ApiTags('settings', 'audit') @ApiBearerAuth()
@Controller()
export class SystemController {
  constructor(private s: SystemService) {}
  @Get('settings') @RequirePermissions('settings.manage') settings() { return this.s.listSettings(); }
  @Put('settings/:key') @RequirePermissions('settings.manage') set(@Param('key') key: string, @Body() d: SettingDto, @CurrentUser() u: AuthUser) { return this.s.setSetting(key, d.value, u); }
  @Get('audit') @RequirePermissions('audit.view') audit(@Query() q: AuditQuery) { return this.s.auditLogs(q); }
  @Get('audit/actions') @RequirePermissions('audit.view') actions() { return this.s.auditActions(); }
}

@Module({ controllers: [SystemController], providers: [SystemService] })
export class SystemModule {}
