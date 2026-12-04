import { Body, Controller, Delete, Get, Injectable, Module, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsDateString, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Matches, Max, Min, ValidateNested } from 'class-validator';
import { DataSource } from 'typeorm';
import { AuthUser, CurrentUser, RequirePermissions } from '../../common/auth/decorators';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/errors';
import { ScopeService } from '../../common/scope/scope.service';
import { validateScheduleDays, pickSchedule, checkEligibility } from '../../common/risk/schedule-eligibility';
import { addDays, localDate, localToUtc } from '../../common/time';
import { ScheduleDay, ScheduleException, ScheduleExceptionType, ScheduleVersion, WorkSchedule } from '../../database/entities';
import { FieldValidationService } from '../field-core/field-validation.service';
import { SettingsService } from '../../common/settings/settings.service';

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
class BreakDto { @ApiProperty() @Matches(HHMM) start: string; @ApiProperty() @Matches(HHMM) end: string; }
class DayDto {
  @ApiProperty({ description: '0=Sunday..6=Saturday' }) @IsInt() @Min(0) @Max(6) day: number;
  @ApiProperty() @Matches(HHMM) start: string;
  @ApiProperty() @Matches(HHMM) end: string;
  @ApiPropertyOptional({ type: [BreakDto] }) @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => BreakDto) breaks?: BreakDto[];
}
class ScheduleDto {
  @ApiProperty() @IsUUID() coordinatorId: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() areaId?: string;
  @ApiProperty() @IsString() @Length(2, 100) name: string;
  @ApiProperty() @IsDateString() effectiveStart: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() effectiveEnd?: string;
  @ApiProperty({ type: [DayDto] }) @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => DayDto) days: DayDto[];
  @ApiPropertyOptional() @IsOptional() @IsIn(['ACTIVE', 'INACTIVE']) status?: 'ACTIVE' | 'INACTIVE';
  @ApiPropertyOptional() @IsOptional() @IsString() changeReason?: string;
}
class ExceptionDto {
  @ApiPropertyOptional({ description: 'Empty = company-wide holiday' }) @IsOptional() @IsUUID() coordinatorId?: string;
  @ApiProperty() @IsDateString() date: string;
  @ApiProperty({ enum: ScheduleExceptionType }) @IsIn(Object.values(ScheduleExceptionType)) type: ScheduleExceptionType;
  @ApiPropertyOptional() @IsOptional() @Matches(HHMM) startTime?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(HHMM) endTime?: string;
  @ApiProperty() @IsString() @Length(3, 500) reason: string;
}
class RangeQuery {
  @ApiPropertyOptional() @IsOptional() @IsUUID() coordinatorId?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() to?: string;
}

@Injectable()
export class SchedulesService {
  constructor(private ds: DataSource, private audit: AuditService, private scope: ScopeService, private field: FieldValidationService, private settings: SettingsService) {}

  async list(q: RangeQuery, actor: AuthUser) {
    const p: unknown[] = [];
    const w = [await this.scope.sqlFilter(actor, 's.coordinator_id', p)];
    if (q.coordinatorId) { p.push(q.coordinatorId); w.push(`s.coordinator_id = $${p.length}`); }
    return this.ds.query(
      `SELECT s.id, s.coordinator_id AS "coordinatorId", u.full_name_ar AS "coordinatorNameAr", u.full_name_en AS "coordinatorNameEn", u.employee_id AS "employeeId",
              s.area_id AS "areaId", a.name_ar AS "areaNameAr", s.name, s.status, s.effective_start AS "effectiveStart", s.effective_end AS "effectiveEnd",
              s.days, s.current_version AS "currentVersion", s.updated_at AS "updatedAt"
         FROM work_schedules s JOIN users u ON u.id = s.coordinator_id LEFT JOIN areas a ON a.id = s.area_id
        WHERE ${w.join(' AND ')} ORDER BY u.full_name_ar, s.effective_start DESC`, p);
  }

  async get(id: string, actor: AuthUser) {
    const s = await this.ds.getRepository(WorkSchedule).findOne({ where: { id } });
    if (!s) throw new AppException('NOT_FOUND');
    await this.scope.assertCoordinator(actor, s.coordinatorId);
    const versions = await this.ds.query(`SELECT v.version, v.days, v.effective_start AS "effectiveStart", v.effective_end AS "effectiveEnd", v.status, v.change_reason AS "changeReason", v.created_at AS "createdAt", u.full_name_ar AS "createdByName" FROM schedule_versions v LEFT JOIN users u ON u.id = v.created_by WHERE v.schedule_id = $1 ORDER BY v.version DESC`, [id]);
    return { ...s, versions };
  }

  private validate(dto: ScheduleDto) {
    const errs = validateScheduleDays(dto.days as ScheduleDay[]);
    if (dto.effectiveEnd && dto.effectiveEnd < dto.effectiveStart) errs.push('effectiveEnd before effectiveStart');
    if (errs.length) throw new AppException('VALIDATION_FAILED', errs);
  }

  private async assertNoConflict(dto: ScheduleDto, excludeId?: string) {
    const [coord] = await this.ds.query(`SELECT user_type FROM users WHERE id = $1 AND deleted_at IS NULL`, [dto.coordinatorId]);
    if (!coord || coord.user_type !== 'COORDINATOR') throw new AppException('VALIDATION_FAILED', { coordinatorId: 'must be a coordinator' });
    // Same start date + overlapping period would be ambiguous (later effectiveStart overrides by design).
    const rows = await this.ds.query(
      `SELECT id, name FROM work_schedules WHERE coordinator_id = $1 AND status = 'ACTIVE' AND id <> COALESCE($4::uuid, '00000000-0000-0000-0000-000000000000')
         AND effective_start = $2::date`, [dto.coordinatorId, dto.effectiveStart, dto.effectiveEnd ?? null, excludeId ?? null]);
    if (rows.length && (dto.status ?? 'ACTIVE') === 'ACTIVE') throw new AppException('SCHEDULE_CONFLICT', { conflictsWith: rows });
  }

  async create(dto: ScheduleDto, actor: AuthUser) {
    this.validate(dto);
    await this.assertNoConflict(dto);
    return this.ds.transaction(async (em) => {
      const s = await em.getRepository(WorkSchedule).save({
        coordinatorId: dto.coordinatorId, areaId: dto.areaId ?? null, name: dto.name, effectiveStart: dto.effectiveStart, effectiveEnd: dto.effectiveEnd ?? null,
        days: dto.days as ScheduleDay[], status: dto.status ?? 'ACTIVE', createdBy: actor.id, currentVersion: 1,
      });
      await em.getRepository(ScheduleVersion).insert({ scheduleId: s.id, version: 1, days: s.days, effectiveStart: s.effectiveStart, effectiveEnd: s.effectiveEnd, areaId: s.areaId, status: s.status, changeReason: dto.changeReason ?? 'created', createdBy: actor.id });
      await this.audit.log({ actor, action: 'SCHEDULE_CREATED', entityType: 'schedule', entityId: s.id, newState: dto }, em);
      return { id: s.id };
    });
  }

  /** Every change creates a new immutable version. */
  async update(id: string, dto: ScheduleDto, actor: AuthUser) {
    this.validate(dto);
    await this.assertNoConflict(dto, id);
    return this.ds.transaction(async (em) => {
      const s = await em.getRepository(WorkSchedule).findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!s) throw new AppException('NOT_FOUND');
      const version = s.currentVersion + 1;
      await em.getRepository(WorkSchedule).update(id, { areaId: dto.areaId ?? null, name: dto.name, effectiveStart: dto.effectiveStart, effectiveEnd: dto.effectiveEnd ?? null, days: dto.days as ScheduleDay[], status: dto.status ?? s.status, currentVersion: version });
      await em.getRepository(ScheduleVersion).insert({ scheduleId: id, version, days: dto.days as ScheduleDay[], effectiveStart: dto.effectiveStart, effectiveEnd: dto.effectiveEnd ?? null, areaId: dto.areaId ?? null, status: dto.status ?? s.status, changeReason: dto.changeReason ?? null, createdBy: actor.id });
      await this.audit.log({ actor, action: 'SCHEDULE_UPDATED', entityType: 'schedule', entityId: id, previousState: { version: s.currentVersion, days: s.days, effectiveStart: s.effectiveStart, effectiveEnd: s.effectiveEnd }, newState: { version, ...dto } }, em);
      return { id, version };
    });
  }

  async exceptions(q: RangeQuery) {
    const p: unknown[] = [q.from ?? addDays(localDate(), -30), q.to ?? addDays(localDate(), 90)];
    let w = `e.date BETWEEN $1 AND $2`;
    if (q.coordinatorId) { p.push(q.coordinatorId); w += ` AND (e.coordinator_id = $3 OR e.coordinator_id IS NULL)`; }
    return this.ds.query(`SELECT e.id, e.coordinator_id AS "coordinatorId", u.full_name_ar AS "coordinatorNameAr", u.full_name_en AS "coordinatorNameEn", e.date, e.type, e.start_time AS "startTime", e.end_time AS "endTime", e.reason, e.created_at AS "createdAt"
      FROM schedule_exceptions e LEFT JOIN users u ON u.id = e.coordinator_id WHERE ${w} ORDER BY e.date`, p);
  }

  async addException(dto: ExceptionDto, actor: AuthUser) {
    if ((dto.type === 'CUSTOM_HOURS' || dto.type === 'APPROVED_EXCEPTION') && (!dto.startTime || !dto.endTime || dto.startTime >= dto.endTime)) {
      throw new AppException('VALIDATION_FAILED', { time: 'startTime < endTime required for this type' });
    }
    const e = await this.ds.getRepository(ScheduleException).save({ ...dto, coordinatorId: dto.coordinatorId ?? null, startTime: dto.startTime ?? null, endTime: dto.endTime ?? null, approvedBy: actor.id });
    await this.audit.log({ actor, action: 'SCHEDULE_EXCEPTION_ADDED', entityType: 'schedule_exception', entityId: e.id, newState: dto });
    return { id: e.id };
  }

  async removeException(id: string, actor: AuthUser) {
    const e = await this.ds.getRepository(ScheduleException).findOne({ where: { id } });
    if (!e) throw new AppException('NOT_FOUND');
    await this.ds.getRepository(ScheduleException).delete(id);
    await this.audit.log({ actor, action: 'SCHEDULE_EXCEPTION_REMOVED', entityType: 'schedule_exception', entityId: id, previousState: e });
    return { id };
  }

  /** Expanded calendar of working windows per coordinator per day (for planning UI). */
  async calendar(q: RangeQuery, actor: AuthUser) {
    const from = q.from ?? localDate();
    const to = q.to ?? addDays(from, 13);
    const schedules = await this.list({ coordinatorId: q.coordinatorId }, actor);
    const exceptions: ScheduleException[] = await this.ds.getRepository(ScheduleException).createQueryBuilder('e').where('e.date BETWEEN :from AND :to', { from, to }).getMany();
    const byCoord = new Map<string, any[]>();
    for (const s of schedules) byCoord.set(s.coordinatorId, [...(byCoord.get(s.coordinatorId) ?? []), s]);
    const out: unknown[] = [];
    for (const [coordinatorId, list] of byCoord) {
      const days: unknown[] = [];
      for (let d = from; d <= to; d = addDays(d, 1)) {
        const sched = pickSchedule(list.map((x) => ({ ...x, effectiveStart: String(x.effectiveStart).slice(0, 10), effectiveEnd: x.effectiveEnd ? String(x.effectiveEnd).slice(0, 10) : null })), d);
        const ex = exceptions.filter((e) => String(e.date).slice(0, 10) === d && (!e.coordinatorId || e.coordinatorId === coordinatorId));
        const noon = localToUtc(d, '12:00');
        const weekday = new Date(`${d}T12:00:00Z`).getUTCDay();
        const windows = sched ? sched.days.filter((x: ScheduleDay) => x.day === weekday) : [];
        const blocked = ex.find((e) => e.type === 'HOLIDAY' || e.type === 'DAY_OFF');
        void noon;
        days.push({ date: d, scheduleId: sched?.id ?? null, windows: blocked ? [] : windows, exceptions: ex.map((e) => ({ type: e.type, reason: e.reason, startTime: e.startTime, endTime: e.endTime })) });
      }
      out.push({ coordinatorId, coordinatorNameAr: list[0].coordinatorNameAr, coordinatorNameEn: list[0].coordinatorNameEn, days });
    }
    return out;
  }

  async eligibility(coordinatorId: string, at: string | undefined, actor: AuthUser) {
    await this.scope.assertCoordinator(actor, coordinatorId);
    const when = at ? new Date(at) : new Date();
    void checkEligibility;
    return { at: when.toISOString(), ...(await this.field.scheduleEligibility(coordinatorId, when)) };
  }
}

@ApiTags('schedules') @ApiBearerAuth()
@Controller()
export class SchedulesController {
  constructor(private s: SchedulesService) {}
  @Get('schedules') @RequirePermissions('schedules.view') list(@Query() q: RangeQuery, @CurrentUser() u: AuthUser) { return this.s.list(q, u); }
  @Get('schedules/calendar') @RequirePermissions('schedules.view') calendar(@Query() q: RangeQuery, @CurrentUser() u: AuthUser) { return this.s.calendar(q, u); }
  @Get('schedules/eligibility/:coordinatorId') @RequirePermissions('schedules.view')
  eligibility(@Param('coordinatorId', ParseUUIDPipe) id: string, @Query('at') at: string | undefined, @CurrentUser() u: AuthUser) { return this.s.eligibility(id, at, u); }
  @Get('schedules/:id') @RequirePermissions('schedules.view') get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.get(id, u); }
  @Post('schedules') @RequirePermissions('schedules.manage') create(@Body() d: ScheduleDto, @CurrentUser() u: AuthUser) { return this.s.create(d, u); }
  @Patch('schedules/:id') @RequirePermissions('schedules.manage') update(@Param('id', ParseUUIDPipe) id: string, @Body() d: ScheduleDto, @CurrentUser() u: AuthUser) { return this.s.update(id, d, u); }
  @Get('schedule-exceptions') @RequirePermissions('schedules.view') exceptions(@Query() q: RangeQuery) { return this.s.exceptions(q); }
  @Post('schedule-exceptions') @RequirePermissions('schedules.manage') addException(@Body() d: ExceptionDto, @CurrentUser() u: AuthUser) { return this.s.addException(d, u); }
  @Delete('schedule-exceptions/:id') @RequirePermissions('schedules.manage') removeException(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.removeException(id, u); }
}

@Module({ controllers: [SchedulesController], providers: [SchedulesService] })
export class SchedulesModule {}
