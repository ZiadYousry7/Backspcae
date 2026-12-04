import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { AlertsService } from '../../common/alerts/alerts.service';
import { AuditService } from '../../common/audit/audit.service';
import { AppException, ERRORS, ErrorCode } from '../../common/errors';
import { point } from '../../common/geo';
import { levelAtLeast, RiskReason } from '../../common/risk/risk-engine';
import { SettingsService } from '../../common/settings/settings.service';
import { localDate, localParts, toMinutes } from '../../common/time';
import {
  Approval, ApprovalType, Attachment, AttachmentStatus, OfflineSessionAuthorization, OosReason, OosRecord, OosType, RiskLevel,
  ScheduledVisit, ScheduledVisitStatus, SessionStatus, StockTransaction, TxStatus, Visit, VisitException, VisitExceptionType, VisitStatus, WorkSession,
} from '../../database/entities';
import { FieldValidationService } from '../field-core/field-validation.service';
import { FieldCtx, FieldOutcome, HardFailure } from './field.types';

export interface StartVisitInput { scheduledVisitId: string }
export interface CompleteVisitInput { visitId?: string; visitClientId?: string; notes?: string }
export interface StockInput { visitId?: string; visitClientId?: string; skuId: string; quantity: number; unitCode: string }
export interface OosInput { visitId?: string; visitClientId?: string; skuId: string; reason: OosReason; oosType: OosType; attachmentId?: string; clientAttachmentId?: string; notes?: string }
export interface BranchClosedInput { scheduledVisitId: string; reason: string; clientAttachmentId?: string }

const REASON_TYPES: Record<OosReason, OosType[]> = {
  NOT_AVAILABLE: [OosType.ZERO_PHYSICAL_STOCK, OosType.NOT_AVAILABLE_FOR_SALE],
  EMPTY_SHELF: [OosType.ZERO_PHYSICAL_STOCK],
  WAREHOUSE_SHORTAGE: [OosType.ZERO_PHYSICAL_STOCK, OosType.NOT_AVAILABLE_FOR_SALE],
  DELIVERY_DELAY: [OosType.ZERO_PHYSICAL_STOCK, OosType.NOT_AVAILABLE_FOR_SALE],
  PRODUCT_DISCONTINUED: [OosType.NOT_AVAILABLE_FOR_SALE, OosType.NOT_LISTED],
  NOT_LISTED: [OosType.NOT_LISTED],
  OTHER: [OosType.ZERO_PHYSICAL_STOCK, OosType.NOT_AVAILABLE_FOR_SALE, OosType.NOT_LISTED],
};

/**
 * Collected findings. Soft rule failures: online => reject, offline => quarantine (REQUIRES_REVIEW).
 * Risk: WARNING => accepted + flagged; SUSPICIOUS (one strong signal, not proof of fraud) => quarantined for human
 * review and excluded from KPIs; RESTRICTED (corroborated signals) => quarantined / blocked where applicable.
 */
class Findings {
  soft: { code: ErrorCode; details?: unknown }[] = [];
  risk: RiskReason[] = [];
  level: RiskLevel = RiskLevel.NORMAL;
  get reviewRequired() { return this.soft.length > 0 || levelAtLeast(this.level, RiskLevel.SUSPICIOUS); }
  reasons() { return [...this.risk, ...this.soft.map((s) => ({ code: s.code, level: RiskLevel.SUSPICIOUS, detail: s.details ? JSON.stringify(s.details) : undefined }))]; }
}

/**
 * Single implementation of every field business rule. Used identically by online REST endpoints and the offline
 * synchronization engine, so an event is validated the same way regardless of how it reached the server.
 */
@Injectable()
export class FieldOpsService {
  constructor(
    private ds: DataSource, private field: FieldValidationService, private settings: SettingsService,
    private alerts: AlertsService, private audit: AuditService,
  ) {}

  // ------------------------------------------------------------------ shared checks
  /** Session, accuracy, risk, area and schedule checks. Hard failures throw; soft ones are collected. */
  private async baseChecks(ctx: FieldCtx): Promise<{ session: WorkSession; f: Findings }> {
    const f = new Findings();
    const { em } = ctx;
    const session = await em.getRepository(WorkSession).findOne({ where: { id: ctx.sessionId } });
    if (!session || session.userId !== ctx.userId) throw new HardFailure('SESSION_REQUIRED');
    if (session.deviceId !== ctx.deviceId) throw new HardFailure('DEVICE_NOT_AUTHORIZED');
    const sessionEnd = session.endedAt ?? session.expiresAt;
    if (!ctx.offline) {
      if (session.status !== SessionStatus.ACTIVE || session.expiresAt < ctx.receivedAt) throw new HardFailure('SESSION_NOT_ACTIVE');
    } else if (ctx.eventAt < new Date(session.startedAt.getTime() - 120_000) || ctx.eventAt > new Date(sessionEnd.getTime() + 120_000)) {
      f.soft.push({ code: 'SESSION_NOT_ACTIVE', details: { eventAt: ctx.eventAt, sessionStart: session.startedAt, sessionEnd } });
    }
    for (const i of ctx.integrityIssues ?? []) f.risk.push({ code: i, level: RiskLevel.SUSPICIOUS, detail: 'offline event integrity' });
    if (ctx.integrityIssues?.length) f.level = RiskLevel.RESTRICTED;

    const maxAcc = await this.settings.get<number>('geo.max_accuracy_m');
    const acc = ctx.location.accuracyM;
    if (acc === null || acc === undefined || acc > maxAcc) {
      if (!ctx.offline) throw new HardFailure('LOCATION_ACCURACY_TOO_LOW', { accuracyM: acc, maxAccuracyM: maxAcc });
      f.soft.push({ code: 'LOCATION_ACCURACY_TOO_LOW', details: { accuracyM: acc } });
    }
    const risk = await this.field.assessFix(ctx.userId, { lat: ctx.location.lat, lng: ctx.location.lng, accuracyM: acc, at: ctx.eventAt },
      { ...(ctx.signals ?? {}), isMocked: ctx.location.isMocked ?? ctx.signals?.isMocked }, { offline: ctx.offline, serverNow: ctx.receivedAt }, em);
    f.risk.push(...risk.reasons.filter((r) => r.level !== RiskLevel.NORMAL));
    if (levelAtLeast(risk.level, f.level)) f.level = risk.level;

    const area = await this.field.checkArea(ctx.userId, ctx.location.lat, ctx.location.lng, ctx.eventAt, em);
    if (!area.assignedAreaIds.length) throw new HardFailure('NO_AREA_ASSIGNED');
    if (!area.inside) {
      if (!ctx.offline && !ctx.reviewOverride) throw new HardFailure('OUTSIDE_ASSIGNED_AREA', { distanceM: area.distanceToAreaM });
      f.soft.push({ code: 'OUTSIDE_ASSIGNED_AREA', details: { distanceM: area.distanceToAreaM } });
    }
    const el = await this.field.scheduleEligibility(ctx.userId, ctx.eventAt, em);
    if (!el.eligible) {
      if (!ctx.offline && !ctx.reviewOverride) throw new HardFailure('OUTSIDE_WORKING_HOURS', el);
      f.soft.push({ code: 'OUTSIDE_WORKING_HOURS', details: el });
    } else if (el.duringBreak) {
      f.risk.push({ code: 'DURING_BREAK', level: RiskLevel.NORMAL, detail: 'event during scheduled break' });
    }
    if (ctx.reviewOverride) { f.soft = []; if (levelAtLeast(f.level, RiskLevel.SUSPICIOUS)) f.level = RiskLevel.WARNING; }
    return { session, f };
  }

  private async branchCheck(ctx: FieldCtx, f: Findings, branchId: string): Promise<number> {
    const [b] = await ctx.em.query(`SELECT id, area_id, status, geofence_radius_m, deleted_at FROM branches WHERE id = $1`, [branchId]);
    if (!b || b.status !== 'ACTIVE' || b.deleted_at) throw new HardFailure('BRANCH_NOT_AUTHORIZED', { reason: 'branch inactive' });
    const areas = await this.field.assignedAreaIds(ctx.userId, ctx.eventAt, ctx.em);
    if (!areas.includes(b.area_id)) throw new HardFailure('BRANCH_NOT_AUTHORIZED');
    const dist = await this.field.branchDistanceM(branchId, ctx.location.lat, ctx.location.lng, ctx.em);
    const allowed = await this.field.branchAllowanceM(b.geofence_radius_m, ctx.location.accuracyM);
    if (dist > allowed) {
      if (!ctx.offline && !ctx.reviewOverride) throw new HardFailure('OUTSIDE_BRANCH_GEOFENCE', { distanceM: Math.round(dist), allowedM: Math.round(allowed) });
      if (!ctx.reviewOverride) f.soft.push({ code: 'OUTSIDE_BRANCH_GEOFENCE', details: { distanceM: Math.round(dist), allowedM: Math.round(allowed) } });
    }
    return Math.round(dist);
  }

  private async resolveVisit(ctx: FieldCtx, visitId?: string, visitClientId?: string): Promise<Visit> {
    const repo = ctx.em.getRepository(Visit);
    const v = visitId ? await repo.findOne({ where: { id: visitId } }) : visitClientId ? await repo.findOne({ where: { clientEventId: visitClientId } }) : null;
    if (!v || v.coordinatorId !== ctx.userId) throw new HardFailure('VISIT_NOT_FOUND');
    if (v.sessionId !== ctx.sessionId) throw new HardFailure('VISIT_NOT_IN_PROGRESS', { reason: 'visit belongs to another session' });
    const windowEnd = v.completedAt ?? (ctx.offline ? new Date(8.64e15) : null);
    if (!ctx.offline && v.status !== VisitStatus.IN_PROGRESS) throw new HardFailure('VISIT_NOT_IN_PROGRESS');
    if (ctx.offline && (ctx.eventAt < new Date(v.startedAt.getTime() - 60_000) || (windowEnd && ctx.eventAt > new Date(windowEnd.getTime() + 60_000)))) {
      throw new HardFailure('VISIT_NOT_IN_PROGRESS', { reason: 'event time outside visit' });
    }
    return v;
  }

  /**
   * A positive stock count and a "zero physical stock" OOS for the same SKU in the same visit cannot both be true.
   * The record is kept (never lost) but held for supervisor review and excluded from KPIs until decided.
   */
  private contradiction(f: Findings, detail: string) {
    f.risk.push({ code: 'CONTRADICTS_SAME_VISIT', level: RiskLevel.SUSPICIOUS, detail });
    if (!levelAtLeast(f.level, RiskLevel.SUSPICIOUS)) f.level = RiskLevel.SUSPICIOUS;
  }

  private status(f: Findings): { status: TxStatus; flagged: boolean } {
    if (f.reviewRequired) return { status: TxStatus.REQUIRES_REVIEW, flagged: true };
    return { status: TxStatus.ACCEPTED, flagged: f.level === RiskLevel.WARNING };
  }

  private async existing(em: EntityManager, table: 'visits' | 'stock_transactions' | 'oos_records', clientEventId: string, userId: string) {
    const col = table === 'visits' ? 'coordinator_id' : 'coordinator_id';
    const [r] = await em.query(`SELECT id, ${col} AS owner FROM ${table} WHERE client_event_id = $1`, [clientEventId]);
    if (r && r.owner !== userId) throw new HardFailure('CONFLICT', { reason: 'clientEventId already used' });
    return r?.id as string | undefined;
  }

  /** Runs a field operation and converts failures into a uniform outcome. */
  async run(ctx: FieldCtx, op: () => Promise<FieldOutcome>): Promise<FieldOutcome> {
    try {
      return await op();
    } catch (e) {
      if (e instanceof HardFailure) return { status: 'REJECTED', code: e.code, message: ERRORS[e.code]?.[1] ?? e.code, data: { details: e.details } };
      throw e;
    }
  }

  /** Online helper: throw HTTP error for rejected outcomes. */
  static toHttp(o: FieldOutcome) {
    if (o.status === 'REJECTED') throw new AppException((o.code as ErrorCode) ?? 'VALIDATION_FAILED', o.data?.details);
    return o;
  }

  // ------------------------------------------------------------------ visits
  async startVisit(ctx: FieldCtx, input: StartVisitInput): Promise<FieldOutcome> {
    const em = ctx.em;
    const dup = await this.existing(em, 'visits', ctx.clientEventId, ctx.userId);
    if (dup) return { status: 'DUPLICATE', entityType: 'visit', entityId: dup };
    const sv = await em.getRepository(ScheduledVisit).findOne({ where: { id: input.scheduledVisitId }, lock: { mode: 'pessimistic_write' } });
    if (!sv || sv.coordinatorId !== ctx.userId) throw new HardFailure('VISIT_NOT_FOUND');
    if (String(sv.scheduledDate).slice(0, 10) !== localDate(ctx.eventAt)) throw new HardFailure('VISIT_NOT_SCHEDULED_TODAY');
    if (![ScheduledVisitStatus.PLANNED, ScheduledVisitStatus.MISSED].includes(sv.status)) throw new HardFailure('VISIT_NOT_STARTABLE', { status: sv.status });
    const { session, f } = await this.baseChecks(ctx);
    const inProgress = await em.query(`SELECT id FROM visits WHERE coordinator_id = $1 AND status = 'IN_PROGRESS'`, [ctx.userId]);
    if (inProgress.length) throw new HardFailure('ANOTHER_VISIT_IN_PROGRESS', { visitId: inProgress[0].id });
    if (await this.settings.get<boolean>('visits.enforce_order')) {
      const earlier = await em.query(`SELECT 1 FROM scheduled_visits WHERE coordinator_id = $1 AND scheduled_date = $2 AND visit_order < $3 AND status = 'PLANNED' LIMIT 1`, [ctx.userId, sv.scheduledDate, sv.visitOrder]);
      if (earlier.length) throw new HardFailure('VISIT_ORDER_ENFORCED');
    }
    const dist = await this.branchCheck(ctx, f, sv.branchId);
    const tolerance = await this.settings.get<number>('visits.late_tolerance_min');
    const lateMinutes = Math.max(0, localParts(ctx.eventAt).minutes - toMinutes(sv.scheduledEndTime) - tolerance);
    const visit = await em.getRepository(Visit).save({
      scheduledVisitId: sv.id, clientEventId: ctx.clientEventId, coordinatorId: ctx.userId, branchId: sv.branchId, sessionId: session.id, deviceId: ctx.deviceId,
      startedAt: ctx.eventAt, startReceivedAt: ctx.receivedAt, startLocation: point(ctx.location.lat, ctx.location.lng), startAccuracyM: ctx.location.accuracyM ?? null,
      startDistanceM: dist, isLate: lateMinutes > 0, lateMinutes, offline: ctx.offline,
      verificationStatus: f.reviewRequired ? 'REQUIRES_REVIEW' : 'VERIFIED', riskLevel: f.level, riskReasons: f.reasons(),
    });
    await em.getRepository(ScheduledVisit).update(sv.id, { status: ScheduledVisitStatus.IN_PROGRESS });
    if (lateMinutes > 0) {
      await em.getRepository(VisitException).insert({ scheduledVisitId: sv.id, type: VisitExceptionType.LATE_ARRIVAL, reason: `Arrived ${lateMinutes} min after window`, source: 'SYSTEM', metadata: { lateMinutes } });
    }
    await this.logLocation(ctx, 'VISIT_START');
    await this.afterRisk(ctx, f, 'visit', visit.id);
    return { status: f.reviewRequired ? 'REQUIRES_REVIEW' : 'ACCEPTED', entityType: 'visit', entityId: visit.id, data: { branchId: sv.branchId, distanceM: dist, isLate: lateMinutes > 0, lateMinutes, reasons: f.reasons() } };
  }

  async completeVisit(ctx: FieldCtx, input: CompleteVisitInput): Promise<FieldOutcome> {
    const em = ctx.em;
    const v = await this.resolveVisit(ctx, input.visitId, input.visitClientId);
    if (v.status === VisitStatus.COMPLETED) return { status: 'DUPLICATE', entityType: 'visit', entityId: v.id };
    const { f } = await this.baseChecks(ctx);
    await this.branchCheck(ctx, f, v.branchId);
    if (ctx.eventAt < v.startedAt) throw new HardFailure('VALIDATION_FAILED', { reason: 'completion before start' });
    await em.getRepository(Visit).update(v.id, {
      status: VisitStatus.COMPLETED, completedAt: ctx.eventAt, completeReceivedAt: ctx.receivedAt, completeLocation: point(ctx.location.lat, ctx.location.lng),
      notes: input.notes ?? v.notes, verificationStatus: f.reviewRequired || v.verificationStatus === 'REQUIRES_REVIEW' ? 'REQUIRES_REVIEW' : 'VERIFIED',
      riskReasons: [...((v.riskReasons as any[]) ?? []), ...f.reasons()] as any,
    });
    await em.getRepository(ScheduledVisit).update(v.scheduledVisitId, { status: ScheduledVisitStatus.COMPLETED });
    await this.logLocation(ctx, 'VISIT_END');
    const [counts] = await em.query(`SELECT (SELECT count(*)::int FROM stock_transactions WHERE visit_id = $1) AS stock, (SELECT count(*)::int FROM oos_records WHERE visit_id = $1) AS oos`, [v.id]);
    void this.alerts.raise({ type: 'VISIT_COMPLETED', subjectUserId: ctx.userId, entityType: 'visit', entityId: v.id, titleAr: 'اكتمال زيارة', titleEn: 'Visit completed', message: `${ctx.username}: ${counts.stock} stock / ${counts.oos} OOS` });
    await this.afterRisk(ctx, f, 'visit', v.id);
    return { status: f.reviewRequired ? 'REQUIRES_REVIEW' : 'ACCEPTED', entityType: 'visit', entityId: v.id, data: { durationMin: Math.round((ctx.eventAt.getTime() - v.startedAt.getTime()) / 60000), ...counts } };
  }

  /** Coordinator reports the branch closed (from the branch location). Creates an exception pending management review. */
  async reportBranchClosed(ctx: FieldCtx, input: BranchClosedInput): Promise<FieldOutcome> {
    const em = ctx.em;
    const sv = await em.getRepository(ScheduledVisit).findOne({ where: { id: input.scheduledVisitId } });
    if (!sv || sv.coordinatorId !== ctx.userId) throw new HardFailure('VISIT_NOT_FOUND');
    if (sv.status === ScheduledVisitStatus.BRANCH_CLOSED) return { status: 'DUPLICATE', entityType: 'visit_exception' };
    if (sv.status !== ScheduledVisitStatus.PLANNED) throw new HardFailure('VISIT_NOT_STARTABLE', { status: sv.status });
    if (!input.reason || input.reason.trim().length < 3) throw new HardFailure('VALIDATION_FAILED', { reason: 'reason required' });
    const { f } = await this.baseChecks(ctx);
    await this.branchCheck(ctx, f, sv.branchId);
    const ex = await em.getRepository(VisitException).save({ scheduledVisitId: sv.id, type: VisitExceptionType.BRANCH_CLOSED, reason: input.reason, recordedBy: ctx.userId, source: 'COORDINATOR',
      metadata: { clientEventId: ctx.clientEventId, lat: ctx.location.lat, lng: ctx.location.lng, eventAt: ctx.eventAt, clientAttachmentId: input.clientAttachmentId ?? null, reasons: f.reasons() } });
    await em.getRepository(ScheduledVisit).update(sv.id, { status: ScheduledVisitStatus.BRANCH_CLOSED });
    await em.getRepository(Approval).insert({ type: ApprovalType.VISIT_EXCEPTION, requestedBy: ctx.userId, entityType: 'visit_exception', entityId: ex.id, payload: { scheduledVisitId: sv.id, type: 'BRANCH_CLOSED' }, reason: input.reason });
    return { status: f.reviewRequired ? 'REQUIRES_REVIEW' : 'ACCEPTED', entityType: 'visit_exception', entityId: ex.id };
  }

  // ------------------------------------------------------------------ inventory
  private async skuCheck(ctx: FieldCtx, skuId: string, branchId: string) {
    const [s] = await ctx.em.query(`SELECT s.id, s.status, s.unit_code, s.deleted_at, p.status AS pstatus, u.allows_decimal FROM skus s JOIN products p ON p.id = s.product_id JOIN units u ON u.code = s.unit_code WHERE s.id = $1`, [skuId]);
    if (!s || s.status !== 'ACTIVE' || s.pstatus !== 'ACTIVE' || s.deleted_at) throw new HardFailure('SKU_INACTIVE');
    const assort = await ctx.em.query(`SELECT count(*)::int AS n, bool_or(sku_id = $2) AS has FROM branch_assortments WHERE branch_id = $1`, [branchId, skuId]);
    return { unitCode: s.unit_code as string, allowsDecimal: s.allows_decimal as boolean, inAssortment: assort[0].n === 0 || !!assort[0].has };
  }

  async recordStock(ctx: FieldCtx, input: StockInput): Promise<FieldOutcome> {
    const em = ctx.em;
    const dup = await this.existing(em, 'stock_transactions', ctx.clientEventId, ctx.userId);
    if (dup) return { status: 'DUPLICATE', entityType: 'stock', entityId: dup };
    if (typeof input.quantity !== 'number' || !Number.isFinite(input.quantity)) throw new HardFailure('VALIDATION_FAILED', { quantity: 'number required' });
    if (input.quantity < 0) throw new HardFailure('NEGATIVE_QUANTITY');
    const v = await this.resolveVisit(ctx, input.visitId, input.visitClientId);
    const sku = await this.skuCheck(ctx, input.skuId, v.branchId);
    if (sku.unitCode !== input.unitCode) throw new HardFailure('UNIT_MISMATCH', { expected: sku.unitCode });
    if (!sku.allowsDecimal && !Number.isInteger(input.quantity)) throw new HardFailure('DECIMAL_NOT_ALLOWED');
    if (input.quantity > 1e8) throw new HardFailure('VALIDATION_FAILED', { quantity: 'too large' });
    const { session, f } = await this.baseChecks(ctx);
    const dist = await this.branchCheck(ctx, f, v.branchId);
    if (!sku.inAssortment) f.risk.push({ code: 'SKU_NOT_IN_BRANCH_ASSORTMENT', level: RiskLevel.WARNING });
    if (input.quantity > 0) {
      const [z] = await em.query(`SELECT 1 FROM oos_records WHERE visit_id = $1 AND sku_id = $2 AND oos_type = 'ZERO_PHYSICAL_STOCK' AND status IN ('ACCEPTED', 'REQUIRES_REVIEW') LIMIT 1`, [v.id, input.skuId]);
      if (z) this.contradiction(f, 'reported zero physical stock in this visit');
    }
    const st = this.status(f);
    const tx = await em.getRepository(StockTransaction).save({
      clientEventId: ctx.clientEventId, coordinatorId: ctx.userId, sessionId: session.id, visitId: v.id, branchId: v.branchId, skuId: input.skuId,
      quantity: String(input.quantity), unitCode: input.unitCode, eventAt: ctx.eventAt, receivedAt: ctx.receivedAt, acceptedAt: st.status === TxStatus.ACCEPTED ? ctx.receivedAt : null,
      location: point(ctx.location.lat, ctx.location.lng), accuracyM: ctx.location.accuracyM ?? null, distanceToBranchM: dist, deviceId: ctx.deviceId,
      status: st.status, offline: ctx.offline, riskLevel: f.level, riskReasons: f.reasons(), chainSeq: ctx.chainSeq ?? null, eventHash: ctx.eventHash ?? null,
      flagged: st.flagged, flagReason: st.flagged ? 'AUTO: ' + f.reasons().filter((r) => r.level !== RiskLevel.NORMAL).map((r) => r.code).join(', ') : null, flaggedAt: st.flagged ? ctx.receivedAt : null,
    });
    await this.logLocation(ctx, 'STOCK');
    await this.afterRisk(ctx, f, 'stock', tx.id);
    if (st.status === TxStatus.ACCEPTED) await this.unusualStockCheck(ctx, tx);
    return { status: st.status === TxStatus.ACCEPTED ? 'ACCEPTED' : 'REQUIRES_REVIEW', entityType: 'stock', entityId: tx.id, data: { reasons: f.reasons() } };
  }

  private async unusualStockCheck(ctx: FieldCtx, tx: StockTransaction) {
    const max = await this.settings.get<number>('stock.unusual_quantity_max');
    const factor = await this.settings.get<number>('stock.unusual_change_factor');
    const [prev] = await ctx.em.query(`SELECT quantity::float AS q FROM stock_transactions WHERE branch_id = $1 AND sku_id = $2 AND id <> $3 AND status = 'ACCEPTED' ORDER BY event_at DESC LIMIT 1`, [tx.branchId, tx.skuId, tx.id]);
    const q = Number(tx.quantity);
    const reason = q > max ? `quantity ${q} > ${max}` : prev && prev.q > 0 && (q / prev.q > factor || (q > 0 && prev.q / q > factor)) ? `changed from ${prev.q} to ${q}` : null;
    if (reason) void this.alerts.raise({ type: 'UNUSUAL_STOCK', subjectUserId: ctx.userId, entityType: 'stock', entityId: tx.id, titleAr: 'كمية مخزون غير معتادة', titleEn: 'Unusual stock submission', message: reason });
  }

  async recordOos(ctx: FieldCtx, input: OosInput): Promise<FieldOutcome> {
    const em = ctx.em;
    const dup = await this.existing(em, 'oos_records', ctx.clientEventId, ctx.userId);
    if (dup) return { status: 'DUPLICATE', entityType: 'oos', entityId: dup };
    if (!Object.values(OosReason).includes(input.reason)) throw new HardFailure('VALIDATION_FAILED', { reason: 'invalid reason' });
    if (!REASON_TYPES[input.reason].includes(input.oosType)) throw new HardFailure('OOS_TYPE_MISMATCH', { allowed: REASON_TYPES[input.reason] });
    if (!input.attachmentId && !input.clientAttachmentId) throw new HardFailure('PHOTO_REQUIRED');
    const att = await em.getRepository(Attachment).findOne({ where: input.attachmentId ? { id: input.attachmentId } : { clientAttachmentId: input.clientAttachmentId! }, lock: { mode: 'pessimistic_write' } });
    if (!att) throw new HardFailure('PHOTO_REQUIRED', { reason: 'photo not uploaded' });
    if (att.uploadedBy !== ctx.userId || att.status !== AttachmentStatus.PENDING_LINK || !att.mimeType.startsWith('image/') || att.scanStatus === 'INFECTED') {
      throw new HardFailure('ATTACHMENT_INVALID', { status: att.status });
    }
    const v = await this.resolveVisit(ctx, input.visitId, input.visitClientId);
    await this.skuCheck(ctx, input.skuId, v.branchId);
    const { session, f } = await this.baseChecks(ctx);
    const dist = await this.branchCheck(ctx, f, v.branchId);
    if (att.captureSource !== 'CAMERA') f.risk.push({ code: 'PHOTO_NOT_FROM_CAMERA', level: RiskLevel.SUSPICIOUS });
    if (att.capturedAt && Math.abs(att.capturedAt.getTime() - ctx.eventAt.getTime()) > 30 * 60_000) f.risk.push({ code: 'PHOTO_TIME_MISMATCH', level: RiskLevel.WARNING, detail: 'photo captured >30 min from event' });
    if (f.risk.some((r) => r.level === RiskLevel.SUSPICIOUS) && f.level === RiskLevel.NORMAL) f.level = RiskLevel.SUSPICIOUS;
    if (input.oosType === OosType.ZERO_PHYSICAL_STOCK) {
      const [c] = await em.query(`SELECT quantity::float AS q FROM stock_transactions WHERE visit_id = $1 AND sku_id = $2 AND quantity > 0 AND status IN ('ACCEPTED', 'REQUIRES_REVIEW') ORDER BY event_at DESC LIMIT 1`, [v.id, input.skuId]);
      if (c) this.contradiction(f, `counted ${c.q} in this visit`);
    }
    const st = this.status(f);
    const rec = await em.getRepository(OosRecord).save({
      clientEventId: ctx.clientEventId, coordinatorId: ctx.userId, sessionId: session.id, visitId: v.id, branchId: v.branchId, skuId: input.skuId,
      reason: input.reason, oosType: input.oosType, notes: input.notes ?? null, attachmentId: att.id, eventAt: ctx.eventAt, receivedAt: ctx.receivedAt,
      acceptedAt: st.status === TxStatus.ACCEPTED ? ctx.receivedAt : null, location: point(ctx.location.lat, ctx.location.lng), accuracyM: ctx.location.accuracyM ?? null,
      distanceToBranchM: dist, deviceId: ctx.deviceId, status: st.status, offline: ctx.offline, riskLevel: f.level, riskReasons: f.reasons(),
      chainSeq: ctx.chainSeq ?? null, eventHash: ctx.eventHash ?? null, flagged: st.flagged,
      flagReason: st.flagged ? 'AUTO: ' + f.reasons().filter((r) => r.level !== RiskLevel.NORMAL).map((r) => r.code).join(', ') : null, flaggedAt: st.flagged ? ctx.receivedAt : null,
    });
    await em.getRepository(Attachment).update(att.id, { status: AttachmentStatus.LINKED, ownerType: 'oos', ownerId: rec.id });
    await this.logLocation(ctx, 'OOS');
    await this.afterRisk(ctx, f, 'oos', rec.id);
    void this.alerts.raise({ type: 'OOS_SUBMITTED', subjectUserId: ctx.userId, entityType: 'oos', entityId: rec.id, titleAr: 'تسجيل عدم توفر', titleEn: 'Out-of-Stock recorded', message: `${input.reason} / ${input.oosType}`, dedupeKey: `OOS:${v.id}:${input.skuId}` });
    return { status: st.status === TxStatus.ACCEPTED ? 'ACCEPTED' : 'REQUIRES_REVIEW', entityType: 'oos', entityId: rec.id, data: { reasons: f.reasons() } };
  }

  // ------------------------------------------------------------------ helpers
  /** Immediate location capture on visit / stock / OOS events. */
  private async logLocation(ctx: FieldCtx, source: string) {
    const area = await this.field.checkArea(ctx.userId, ctx.location.lat, ctx.location.lng, ctx.eventAt, ctx.em);
    await ctx.em.query(
      `INSERT INTO location_logs (client_event_id, user_id, session_id, device_id, location, accuracy_m, is_mocked, source, recorded_at, received_at, inside_area)
       VALUES ($1,$2,$3,$4, ST_SetSRID(ST_MakePoint($5,$6),4326), $7, $8, $9, $10, $11, $12) ON CONFLICT (client_event_id) DO NOTHING`,
      [`${ctx.clientEventId}:loc`.slice(0, 64), ctx.userId, ctx.sessionId, ctx.deviceId, ctx.location.lng, ctx.location.lat, ctx.location.accuracyM ?? null, !!ctx.location.isMocked, source, ctx.eventAt, ctx.receivedAt, area.inside]);
  }

  private async afterRisk(ctx: FieldCtx, f: Findings, entityType: string, entityId: string) {
    if (f.level === RiskLevel.NORMAL && !f.soft.length) return;
    await this.field.recordSecurityEvent({
      userId: ctx.userId, deviceId: ctx.deviceId, sessionId: ctx.sessionId, eventType: `${entityType.toUpperCase()}_SUBMISSION`,
      risk: { level: f.reviewRequired ? RiskLevel.RESTRICTED : f.level, reasons: f.reasons() }, decision: f.reviewRequired ? 'QUARANTINED' : 'ACCEPTED_FLAGGED',
      lat: ctx.location.lat, lng: ctx.location.lng, entityType, entityId,
    }, ctx.em);
    if (f.reviewRequired) {
      void this.alerts.raise({ type: 'QUARANTINED_EVENT', subjectUserId: ctx.userId, entityType, entityId, titleAr: 'معاملة تحتاج مراجعة', titleEn: 'Transaction requires review', message: f.reasons().map((r) => r.code).join(', '), dedupeKey: `QUARANTINE:${ctx.userId}:${entityType}` });
    }
  }

  /** Online authorization check helper for the offline token holder. */
  async activeAuthorization(em: EntityManager, sessionId: string) {
    return em.getRepository(OfflineSessionAuthorization).findOne({ where: { sessionId }, order: { issuedAt: 'DESC' } });
  }

  async auditOutcome(ctx: FieldCtx, action: string, o: FieldOutcome) {
    await this.audit.log({ actor: { id: ctx.userId, username: ctx.username }, action, entityType: o.entityType, entityId: o.entityId ?? null, result: o.status === 'REJECTED' ? 'FAILURE' : 'SUCCESS', reason: o.code ?? o.status, deviceId: ctx.deviceId }, ctx.em);
  }
}
