import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { AuditService } from '../../common/audit/audit.service';
import { AuthUser } from '../../common/auth/decorators';
import { AppException } from '../../common/errors';
import { paged, PageQuery } from '../../common/pagination';
import { ScopeService } from '../../common/scope/scope.service';
import { localDate, toMinutes, addDays } from '../../common/time';
import { pickSchedule } from '../../common/risk/schedule-eligibility';
import { Approval, ScheduledVisit, ScheduledVisitStatus, VisitException, VisitExceptionType, VisitPlan, WorkSchedule } from '../../database/entities';

export interface PlannedVisitInput { branchId: string; startTime: string; endTime: string; visitOrder?: number; expectedDurationMin?: number }

/** Visit planning (management). Coordinators can never modify plans. */
@Injectable()
export class VisitPlansService {
  constructor(private ds: DataSource, private audit: AuditService, private scope: ScopeService) {}

  /** Validates windows, duplicates, overlap, branch area and the coordinator's working hours. */
  private async validate(em: EntityManager, coordinatorId: string, date: string, visits: PlannedVisitInput[], excludeIds: string[] = []) {
    if (date < localDate()) throw new AppException('VALIDATION_FAILED', { date: 'cannot plan in the past' });
    const [coord] = await em.query(`SELECT user_type, status FROM users WHERE id = $1 AND deleted_at IS NULL`, [coordinatorId]);
    if (!coord || coord.user_type !== 'COORDINATOR') throw new AppException('VALIDATION_FAILED', { coordinatorId: 'must be a coordinator' });
    const areaRows: { area_id: string }[] = await em.query(`SELECT area_id FROM area_assignments WHERE user_id = $1 AND assignment_role = 'COORDINATOR' AND effective_to IS NULL`, [coordinatorId]);
    const areas = new Set(areaRows.map((r) => r.area_id));
    const existing: { branch_id: string; scheduled_start_time: string; scheduled_end_time: string; id: string }[] = await em.query(
      `SELECT id, branch_id, scheduled_start_time, scheduled_end_time FROM scheduled_visits WHERE coordinator_id = $1 AND scheduled_date = $2 AND status NOT IN ('CANCELLED','RESCHEDULED') AND NOT (id = ANY($3::uuid[]))`,
      [coordinatorId, date, excludeIds]);
    const schedules = await em.getRepository(WorkSchedule).find({ where: { coordinatorId } });
    const sched = pickSchedule(schedules.map((s) => ({ ...s, effectiveStart: String(s.effectiveStart).slice(0, 10), effectiveEnd: s.effectiveEnd ? String(s.effectiveEnd).slice(0, 10) : null })), date);
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
    const ex: { type: string; start_time: string | null; end_time: string | null }[] = await em.query(`SELECT type, start_time, end_time FROM schedule_exceptions WHERE date = $1 AND (coordinator_id = $2 OR coordinator_id IS NULL)`, [date, coordinatorId]);
    if (ex.some((e) => e.type === 'HOLIDAY' || e.type === 'DAY_OFF')) throw new AppException('SCHEDULE_CONFLICT', { reason: 'holiday / day off' });
    const custom = ex.find((e) => e.type === 'CUSTOM_HOURS');
    const windows: { start: string; end: string }[] = custom ? [{ start: custom.start_time!, end: custom.end_time! }] : (sched?.days ?? []).filter((d) => d.day === weekday);
    for (const e of ex.filter((x) => x.type === 'APPROVED_EXCEPTION' && x.start_time)) windows.push({ start: e.start_time!, end: e.end_time! });
    if (!windows.length) throw new AppException('SCHEDULE_CONFLICT', { reason: 'not a working day for this coordinator' });
    const errors: string[] = [];
    const all = [...existing.map((e) => ({ branchId: e.branch_id, startTime: e.scheduled_start_time, endTime: e.scheduled_end_time })), ...visits];
    const seen = new Set<string>();
    for (const v of visits) {
      if (!/^\d{2}:\d{2}$/.test(v.startTime) || !/^\d{2}:\d{2}$/.test(v.endTime) || toMinutes(v.startTime) >= toMinutes(v.endTime)) { errors.push(`invalid window for branch ${v.branchId}`); continue; }
      if (seen.has(v.branchId) || existing.some((e) => e.branch_id === v.branchId)) errors.push(`duplicate branch ${v.branchId} on ${date}`);
      seen.add(v.branchId);
      if (!windows.some((w) => toMinutes(v.startTime) >= toMinutes(w.start) && toMinutes(v.endTime) <= toMinutes(w.end))) errors.push(`window ${v.startTime}-${v.endTime} outside working hours`);
      const [b] = await em.query(`SELECT area_id, status FROM branches WHERE id = $1 AND deleted_at IS NULL`, [v.branchId]);
      if (!b || b.status !== 'ACTIVE') errors.push(`branch ${v.branchId} not active`);
      else if (!areas.has(b.area_id)) errors.push(`branch ${v.branchId} is outside the coordinator's area`);
    }
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j];
      if (toMinutes(a.startTime) < toMinutes(b.endTime) && toMinutes(b.startTime) < toMinutes(a.endTime) && (visits.includes(a as any) || visits.includes(b as any))) errors.push(`overlapping windows ${a.startTime}-${a.endTime} / ${b.startTime}-${b.endTime}`);
    }
    if (errors.length) throw new AppException('SCHEDULE_CONFLICT', { errors: [...new Set(errors)] });
  }

  private async planFor(em: EntityManager, coordinatorId: string, date: string, actor: AuthUser, notes?: string) {
    let plan = await em.getRepository(VisitPlan).findOne({ where: { coordinatorId, planDate: date } });
    if (!plan) plan = await em.getRepository(VisitPlan).save({ coordinatorId, planDate: date, notes: notes ?? null, createdBy: actor.id });
    return plan;
  }

  async list(q: PageQuery & { date?: string; from?: string; to?: string; coordinatorId?: string; areaId?: string; status?: string; branchId?: string }, actor: AuthUser) {
    const p: unknown[] = [];
    const w = [await this.scope.sqlFilter(actor, 'sv.coordinator_id', p)];
    const add = (sql: string, v: unknown) => { p.push(v); w.push(sql.replace('?', `$${p.length}`)); };
    if (q.date) add('sv.scheduled_date = ?', q.date);
    if (q.from) add('sv.scheduled_date >= ?', q.from);
    if (q.to) add('sv.scheduled_date <= ?', q.to);
    if (q.coordinatorId) add('sv.coordinator_id = ?', q.coordinatorId);
    if (q.branchId) add('sv.branch_id = ?', q.branchId);
    if (q.areaId) add('b.area_id = ?', q.areaId);
    if (q.status) add('sv.status = ?', q.status);
    const [{ count }] = await this.ds.query(`SELECT count(*)::int AS count FROM scheduled_visits sv JOIN branches b ON b.id = sv.branch_id WHERE ${w.join(' AND ')}`, p);
    p.push(q.pageSize, (q.page - 1) * q.pageSize);
    const items = await this.ds.query(
      `SELECT sv.id, sv.visit_plan_id AS "visitPlanId", sv.scheduled_date AS "scheduledDate", sv.scheduled_start_time AS "startTime", sv.scheduled_end_time AS "endTime",
              sv.visit_order AS "visitOrder", sv.expected_duration_min AS "expectedDurationMin", sv.status, sv.source, sv.rescheduled_from_id AS "rescheduledFromId",
              u.id AS "coordinatorId", u.full_name_ar AS "coordinatorNameAr", u.full_name_en AS "coordinatorNameEn",
              b.id AS "branchId", b.code AS "branchCode", b.name_ar AS "branchNameAr", b.name_en AS "branchNameEn", a.name_ar AS "areaNameAr", a.name_en AS "areaNameEn",
              v.id AS "visitId", v.started_at AS "actualStart", v.completed_at AS "actualEnd", v.is_late AS "isLate", v.late_minutes AS "lateMinutes", v.verification_status AS "verificationStatus",
              v.start_distance_m AS "startDistanceM", v.offline,
              CASE WHEN v.completed_at IS NOT NULL THEN round(extract(epoch FROM v.completed_at - v.started_at) / 60) END AS "actualDurationMin",
              (SELECT count(*)::int FROM stock_transactions t WHERE t.visit_id = v.id) AS "stockCount",
              (SELECT count(*)::int FROM oos_records o WHERE o.visit_id = v.id) AS "oosCount",
              (SELECT json_agg(json_build_object('id', e.id, 'type', e.type, 'reason', e.reason, 'source', e.source, 'metadata', e.metadata, 'createdAt', e.created_at, 'approvalId', ap.id, 'approvalStatus', ap.status))
                 FROM visit_exceptions e LEFT JOIN approvals ap ON ap.entity_type = 'visit_exception' AND ap.entity_id = e.id WHERE e.scheduled_visit_id = sv.id) AS exceptions
         FROM scheduled_visits sv JOIN users u ON u.id = sv.coordinator_id JOIN branches b ON b.id = sv.branch_id JOIN areas a ON a.id = b.area_id
         LEFT JOIN visits v ON v.scheduled_visit_id = sv.id
        WHERE ${w.join(' AND ')} ORDER BY sv.scheduled_date DESC, u.full_name_ar, sv.visit_order LIMIT $${p.length - 1} OFFSET $${p.length}`, p);
    return paged(items, count, q);
  }

  async create(dto: { coordinatorId: string; planDate: string; visits: PlannedVisitInput[]; notes?: string }, actor: AuthUser) {
    await this.scope.assertCoordinator(actor, dto.coordinatorId);
    return this.ds.transaction(async (em) => {
      await this.validate(em, dto.coordinatorId, dto.planDate, dto.visits);
      const plan = await this.planFor(em, dto.coordinatorId, dto.planDate, actor, dto.notes);
      const [{ max }] = await em.query(`SELECT COALESCE(max(visit_order), 0)::int AS max FROM scheduled_visits WHERE visit_plan_id = $1`, [plan.id]);
      const sorted = [...dto.visits].sort((a, b) => (a.visitOrder ?? toMinutes(a.startTime)) - (b.visitOrder ?? toMinutes(b.startTime)));
      const ids: string[] = [];
      for (const [i, v] of sorted.entries()) {
        const sv = await em.getRepository(ScheduledVisit).save({ visitPlanId: plan.id, coordinatorId: dto.coordinatorId, branchId: v.branchId, scheduledDate: dto.planDate,
          scheduledStartTime: v.startTime, scheduledEndTime: v.endTime, visitOrder: v.visitOrder ?? max + i + 1, expectedDurationMin: v.expectedDurationMin ?? 30, createdBy: actor.id });
        ids.push(sv.id);
      }
      await this.audit.log({ actor, action: 'VISIT_PLAN_SAVED', entityType: 'visit_plan', entityId: plan.id, newState: dto }, em);
      return { planId: plan.id, scheduledVisitIds: ids };
    });
  }

  /** Copies a coordinator's plan to other dates (weekly planning). Dates failing validation are reported. */
  async copy(dto: { coordinatorId: string; fromDate: string; toDates: string[] }, actor: AuthUser) {
    const src: any[] = await this.ds.query(`SELECT branch_id, scheduled_start_time, scheduled_end_time, visit_order, expected_duration_min FROM scheduled_visits WHERE coordinator_id = $1 AND scheduled_date = $2 AND status NOT IN ('CANCELLED','RESCHEDULED') ORDER BY visit_order`, [dto.coordinatorId, dto.fromDate]);
    if (!src.length) throw new AppException('NOT_FOUND', { reason: 'no visits on source date' });
    const results: { date: string; ok: boolean; error?: unknown }[] = [];
    for (const date of dto.toDates.slice(0, 31)) {
      try {
        await this.create({ coordinatorId: dto.coordinatorId, planDate: date, visits: src.map((s) => ({ branchId: s.branch_id, startTime: s.scheduled_start_time, endTime: s.scheduled_end_time, visitOrder: s.visit_order, expectedDurationMin: s.expected_duration_min })) }, actor);
        results.push({ date, ok: true });
      } catch (e) {
        results.push({ date, ok: false, error: (e as AppException).getResponse?.() ?? String(e) });
      }
    }
    return results;
  }

  private async getSv(em: EntityManager, id: string, actor: AuthUser) {
    const sv = await em.getRepository(ScheduledVisit).findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!sv) throw new AppException('NOT_FOUND');
    await this.scope.assertCoordinator(actor, sv.coordinatorId);
    return sv;
  }

  async reschedule(id: string, dto: { newDate: string; startTime: string; endTime: string; reason: string }, actor: AuthUser) {
    return this.ds.transaction(async (em) => {
      const sv = await this.getSv(em, id, actor);
      if (![ScheduledVisitStatus.PLANNED, ScheduledVisitStatus.MISSED, ScheduledVisitStatus.BRANCH_CLOSED].includes(sv.status)) throw new AppException('VISIT_NOT_STARTABLE', { status: sv.status });
      await em.getRepository(ScheduledVisit).update(id, { status: ScheduledVisitStatus.RESCHEDULED });
      await this.validate(em, sv.coordinatorId, dto.newDate, [{ branchId: sv.branchId, startTime: dto.startTime, endTime: dto.endTime }], [id]);
      const plan = await this.planFor(em, sv.coordinatorId, dto.newDate, actor);
      const [{ max }] = await em.query(`SELECT COALESCE(max(visit_order), 0)::int AS max FROM scheduled_visits WHERE visit_plan_id = $1`, [plan.id]);
      const nv = await em.getRepository(ScheduledVisit).save({ visitPlanId: plan.id, coordinatorId: sv.coordinatorId, branchId: sv.branchId, scheduledDate: dto.newDate, scheduledStartTime: dto.startTime,
        scheduledEndTime: dto.endTime, visitOrder: max + 1, expectedDurationMin: sv.expectedDurationMin, rescheduledFromId: sv.id, source: sv.source, createdBy: actor.id });
      await em.getRepository(VisitException).insert({ scheduledVisitId: sv.id, type: VisitExceptionType.RESCHEDULED, reason: dto.reason, recordedBy: actor.id, source: 'MANAGEMENT', metadata: { newScheduledVisitId: nv.id, newDate: dto.newDate } });
      await this.audit.log({ actor, action: 'VISIT_RESCHEDULED', entityType: 'scheduled_visit', entityId: id, previousState: { date: sv.scheduledDate, start: sv.scheduledStartTime }, newState: { id: nv.id, ...dto }, reason: dto.reason }, em);
      return { id: nv.id };
    });
  }

  async addAdditional(dto: { coordinatorId: string; branchId: string; date: string; startTime: string; endTime: string; reason: string }, actor: AuthUser) {
    await this.scope.assertCoordinator(actor, dto.coordinatorId);
    return this.ds.transaction(async (em) => {
      await this.validate(em, dto.coordinatorId, dto.date, [{ branchId: dto.branchId, startTime: dto.startTime, endTime: dto.endTime }]);
      const plan = await this.planFor(em, dto.coordinatorId, dto.date, actor);
      const [{ max }] = await em.query(`SELECT COALESCE(max(visit_order), 0)::int AS max FROM scheduled_visits WHERE visit_plan_id = $1`, [plan.id]);
      const sv = await em.getRepository(ScheduledVisit).save({ visitPlanId: plan.id, coordinatorId: dto.coordinatorId, branchId: dto.branchId, scheduledDate: dto.date, scheduledStartTime: dto.startTime, scheduledEndTime: dto.endTime, visitOrder: max + 1, source: 'ADDITIONAL', createdBy: actor.id });
      await em.getRepository(VisitException).insert({ scheduledVisitId: sv.id, type: VisitExceptionType.ADDITIONAL, reason: dto.reason, recordedBy: actor.id, source: 'MANAGEMENT' });
      await this.audit.log({ actor, action: 'ADDITIONAL_VISIT_ADDED', entityType: 'scheduled_visit', entityId: sv.id, newState: dto, reason: dto.reason }, em);
      return { id: sv.id };
    });
  }

  async recordException(id: string, dto: { type: 'MISSED' | 'BRANCH_CLOSED' | 'CANCELLED' | 'LATE_ARRIVAL'; reason: string }, actor: AuthUser) {
    if (!dto.reason || dto.reason.trim().length < 3) throw new AppException('VALIDATION_FAILED', { reason: 'required' });
    return this.ds.transaction(async (em) => {
      const sv = await this.getSv(em, id, actor);
      const target: Partial<Record<string, ScheduledVisitStatus>> = { MISSED: ScheduledVisitStatus.MISSED, BRANCH_CLOSED: ScheduledVisitStatus.BRANCH_CLOSED, CANCELLED: ScheduledVisitStatus.CANCELLED };
      if (target[dto.type]) {
        if ([ScheduledVisitStatus.COMPLETED, ScheduledVisitStatus.IN_PROGRESS, ScheduledVisitStatus.RESCHEDULED].includes(sv.status)) throw new AppException('VISIT_NOT_STARTABLE', { status: sv.status });
        await em.getRepository(ScheduledVisit).update(id, { status: target[dto.type] });
      }
      await em.getRepository(VisitException).insert({ scheduledVisitId: id, type: dto.type as VisitExceptionType, reason: dto.reason, recordedBy: actor.id, source: 'MANAGEMENT' });
      await this.audit.log({ actor, action: 'VISIT_EXCEPTION_RECORDED', entityType: 'scheduled_visit', entityId: id, previousState: { status: sv.status }, newState: dto, reason: dto.reason }, em);
      return { id };
    });
  }

  /** Approve / reject a coordinator-reported exception (e.g. branch closed). */
  async decideException(approvalId: string, decision: 'APPROVED' | 'REJECTED', note: string, actor: AuthUser) {
    return this.ds.transaction(async (em) => {
      const a = await em.getRepository(Approval).findOne({ where: { id: approvalId } });
      if (!a || a.status !== 'PENDING' || a.type !== 'VISIT_EXCEPTION') throw new AppException('NOT_FOUND');
      await this.scope.assertCoordinator(actor, a.requestedBy);
      await em.getRepository(Approval).update(a.id, { status: decision, decidedBy: actor.id, decidedAt: new Date(), decisionNote: note });
      if (decision === 'REJECTED') {
        const svId = (a.payload as { scheduledVisitId: string }).scheduledVisitId;
        await em.getRepository(ScheduledVisit).update({ id: svId, status: ScheduledVisitStatus.BRANCH_CLOSED }, { status: ScheduledVisitStatus.MISSED });
      }
      await this.audit.log({ actor, action: 'VISIT_EXCEPTION_DECIDED', entityType: 'approval', entityId: a.id, newState: { decision }, reason: note }, em);
      return { id: a.id, status: decision };
    });
  }

  async detail(visitId: string, actor: AuthUser) {
    const [v] = await this.ds.query(
      `SELECT v.*, ST_Y(v.start_location) AS "startLat", ST_X(v.start_location) AS "startLng", ST_Y(v.complete_location) AS "completeLat", ST_X(v.complete_location) AS "completeLng",
              b.name_ar AS "branchNameAr", b.name_en AS "branchNameEn", ST_Y(b.location) AS "branchLat", ST_X(b.location) AS "branchLng", b.geofence_radius_m AS "geofenceRadiusM",
              sv.scheduled_date AS "scheduledDate", sv.scheduled_start_time AS "scheduledStartTime", sv.scheduled_end_time AS "scheduledEndTime", u.full_name_ar AS "coordinatorNameAr", u.full_name_en AS "coordinatorNameEn"
         FROM visits v JOIN branches b ON b.id = v.branch_id JOIN scheduled_visits sv ON sv.id = v.scheduled_visit_id JOIN users u ON u.id = v.coordinator_id WHERE v.id = $1`, [visitId]);
    if (!v) throw new AppException('NOT_FOUND');
    await this.scope.assertCoordinator(actor, v.coordinator_id);
    const stock = await this.ds.query(`SELECT t.id, s.sku_code AS "skuCode", p.name_ar AS "productNameAr", p.name_en AS "productNameEn", t.quantity::float AS quantity, t.unit_code AS "unitCode", t.status, t.event_at AS "eventAt", t.flagged FROM stock_transactions t JOIN skus s ON s.id = t.sku_id JOIN products p ON p.id = s.product_id WHERE t.visit_id = $1 ORDER BY t.event_at`, [visitId]);
    const oos = await this.ds.query(`SELECT o.id, s.sku_code AS "skuCode", p.name_ar AS "productNameAr", p.name_en AS "productNameEn", o.reason, o.oos_type AS "oosType", o.attachment_id AS "attachmentId", o.status, o.event_at AS "eventAt", o.flagged FROM oos_records o JOIN skus s ON s.id = o.sku_id JOIN products p ON p.id = s.product_id WHERE o.visit_id = $1 ORDER BY o.event_at`, [visitId]);
    return { ...v, stock, oos };
  }

  async sessions(q: PageQuery & { date?: string; coordinatorId?: string; status?: string }, actor: AuthUser) {
    const p: unknown[] = [];
    const w = [await this.scope.sqlFilter(actor, 's.user_id', p)];
    if (q.date) { p.push(q.date); w.push(`(s.started_at AT TIME ZONE 'Africa/Cairo')::date = $${p.length}`); }
    if (q.coordinatorId) { p.push(q.coordinatorId); w.push(`s.user_id = $${p.length}`); }
    if (q.status) { p.push(q.status); w.push(`s.status = $${p.length}`); }
    const [{ count }] = await this.ds.query(`SELECT count(*)::int AS count FROM work_sessions s WHERE ${w.join(' AND ')}`, p);
    p.push(q.pageSize, (q.page - 1) * q.pageSize);
    const items = await this.ds.query(
      `SELECT s.id, s.user_id AS "userId", s.status, s.login_time AS "loginTime", s.started_at AS "startedAt", s.expires_at AS "expiresAt", s.ended_at AS "endedAt", s.end_reason AS "endReason",
              s.last_location_at AS "lastLocationAt", s.pending_sync_count AS "pendingSyncCount", s.last_sync_at AS "lastSyncAt", s.risk_level AS "riskLevel",
              u.full_name_ar AS "coordinatorNameAr", u.full_name_en AS "coordinatorNameEn", u.employee_id AS "employeeId", a.name_ar AS "areaNameAr", a.name_en AS "areaNameEn",
              (SELECT count(*)::int FROM location_logs l WHERE l.session_id = s.id) AS "locationPoints"
         FROM work_sessions s JOIN users u ON u.id = s.user_id JOIN areas a ON a.id = s.area_id WHERE ${w.join(' AND ')} ORDER BY s.started_at DESC LIMIT $${p.length - 1} OFFSET $${p.length}`, p);
    return paged(items, count, q);
  }

  todayDefault() { return localDate(); }
  next(d: string) { return addDays(d, 1); }
}
