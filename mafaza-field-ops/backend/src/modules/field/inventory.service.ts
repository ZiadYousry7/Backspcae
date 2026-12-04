import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuditService } from '../../common/audit/audit.service';
import { AuthUser } from '../../common/auth/decorators';
import { AppException } from '../../common/errors';
import { paged, PageQuery, sortClause } from '../../common/pagination';
import { ScopeService } from '../../common/scope/scope.service';
import { Comment, CorrectionTransaction, CorrectionType, TxStatus } from '../../database/entities';

export interface TxQuery extends PageQuery {
  from?: string; to?: string; coordinatorId?: string; branchId?: string; skuId?: string; areaId?: string; categoryId?: string;
  status?: string; flagged?: string; reason?: string; oosType?: string; supervisorId?: string; offline?: string;
}

type Kind = 'stock' | 'oos';
const TABLE: Record<Kind, string> = { stock: 'stock_transactions', oos: 'oos_records' };

/** Management view of inventory transactions: lists, detail, flags, corrections (non-destructive) and reviews. */
@Injectable()
export class InventoryService {
  constructor(private ds: DataSource, private audit: AuditService, private scope: ScopeService) {}

  private async where(kind: Kind, q: TxQuery, actor: AuthUser, p: unknown[]) {
    const w = [await this.scope.sqlFilter(actor, 't.coordinator_id', p)];
    const add = (sql: string, v: unknown) => { p.push(v); w.push(sql.replace('?', `$${p.length}`)); };
    if (q.from) add('t.event_at >= ?', new Date(q.from));
    if (q.to) add('t.event_at <= ?', new Date(q.to));
    if (q.coordinatorId) add('t.coordinator_id = ?', q.coordinatorId);
    if (q.branchId) add('t.branch_id = ?', q.branchId);
    if (q.skuId) add('t.sku_id = ?', q.skuId);
    if (q.areaId) add('b.area_id = ?', q.areaId);
    if (q.categoryId) add('p.category_id = ?', q.categoryId);
    if (q.supervisorId) add('u.supervisor_id = ?', q.supervisorId);
    if (q.status) add('t.status = ?', q.status);
    if (q.flagged === 'true') w.push('t.flagged');
    if (q.offline === 'true') w.push('t.offline');
    if (kind === 'oos' && q.reason) add('t.reason = ?', q.reason);
    if (kind === 'oos' && q.oosType) add('t.oos_type = ?', q.oosType);
    if (q.search) { p.push(`%${q.search}%`); w.push(`(s.sku_code ILIKE $${p.length} OR p.name_ar ILIKE $${p.length} OR p.name_en ILIKE $${p.length} OR b.name_ar ILIKE $${p.length} OR u.full_name_ar ILIKE $${p.length})`); }
    return w.join(' AND ');
  }

  private select(kind: Kind) {
    const extra = kind === 'stock'
      ? `t.quantity::float AS quantity, t.unit_code AS "unitCode",
         (SELECT (c.corrected_values->>'quantity')::float FROM correction_transactions c WHERE c.original_type = 'STOCK' AND c.original_id = t.id AND c.correction_type = 'QUANTITY_CORRECTION' ORDER BY c.created_at DESC LIMIT 1) AS "correctedQuantity"`
      : `t.reason, t.oos_type AS "oosType", t.notes, t.attachment_id AS "attachmentId"`;
    return `t.id, t.client_event_id AS "clientEventId", t.status, t.event_at AS "eventAt", t.received_at AS "receivedAt", t.accepted_at AS "acceptedAt",
      ST_Y(t.location) AS lat, ST_X(t.location) AS lng, t.accuracy_m AS "accuracyM", t.distance_to_branch_m AS "distanceToBranchM", t.offline, t.risk_level AS "riskLevel", t.risk_reasons AS "riskReasons",
      t.flagged, t.flag_reason AS "flagReason", t.counts_for_kpi AS "countsForKpi", t.visit_id AS "visitId", t.chain_seq AS "chainSeq",
      u.id AS "coordinatorId", u.full_name_ar AS "coordinatorNameAr", u.full_name_en AS "coordinatorNameEn", u.employee_id AS "employeeId",
      b.id AS "branchId", b.code AS "branchCode", b.name_ar AS "branchNameAr", b.name_en AS "branchNameEn", a.name_ar AS "areaNameAr", a.name_en AS "areaNameEn",
      s.id AS "skuId", s.sku_code AS "skuCode", p.name_ar AS "productNameAr", p.name_en AS "productNameEn", c.name_ar AS "categoryNameAr", c.name_en AS "categoryNameEn", ${extra}`;
  }

  private from(kind: Kind) {
    return `${TABLE[kind]} t JOIN users u ON u.id = t.coordinator_id JOIN branches b ON b.id = t.branch_id JOIN areas a ON a.id = b.area_id
            JOIN skus s ON s.id = t.sku_id JOIN products p ON p.id = s.product_id JOIN product_categories c ON c.id = p.category_id`;
  }

  async list(kind: Kind, q: TxQuery, actor: AuthUser) {
    const p: unknown[] = [];
    const w = await this.where(kind, q, actor, p);
    const [col, dir] = sortClause(q, { eventAt: 't.event_at', receivedAt: 't.received_at', branch: 'b.name_ar', coordinator: 'u.full_name_ar', sku: 's.sku_code' }, 't.event_at');
    const [{ count }] = await this.ds.query(`SELECT count(*)::int AS count FROM ${this.from(kind)} WHERE ${w}`, p);
    p.push(q.pageSize, (q.page - 1) * q.pageSize);
    const items = await this.ds.query(`SELECT ${this.select(kind)} FROM ${this.from(kind)} WHERE ${w} ORDER BY ${col} ${dir} LIMIT $${p.length - 1} OFFSET $${p.length}`, p);
    return paged(items, count, q);
  }

  async exportRows(kind: Kind, q: TxQuery, actor: AuthUser) {
    const p: unknown[] = [];
    const w = await this.where(kind, q, actor, p);
    return this.ds.query(`SELECT ${this.select(kind)} FROM ${this.from(kind)} WHERE ${w} ORDER BY t.event_at DESC LIMIT 50000`, p);
  }

  async get(kind: Kind, id: string, actor: AuthUser) {
    const p: unknown[] = [id];
    const scope = await this.scope.sqlFilter(actor, 't.coordinator_id', p);
    const [row] = await this.ds.query(`SELECT ${this.select(kind)}, t.device_id AS "deviceId", t.session_id AS "sessionId", t.event_hash AS "eventHash" FROM ${this.from(kind)} WHERE t.id = $1 AND ${scope}`, p);
    if (!row) throw new AppException('NOT_FOUND');
    const corrections = await this.ds.query(`SELECT c.id, c.correction_type AS "correctionType", c.previous_values AS "previousValues", c.corrected_values AS "correctedValues", c.reason, c.created_at AS "createdAt", u.full_name_ar AS "createdByName"
      FROM correction_transactions c JOIN users u ON u.id = c.created_by WHERE c.original_type = $1 AND c.original_id = $2 ORDER BY c.created_at`, [kind.toUpperCase(), id]);
    const comments = await this.comments(kind, id);
    const sync = await this.ds.query(`SELECT status, result_code AS code, integrity_ok AS "integrityOk", integrity_issues AS "integrityIssues", seq, received_at AS "receivedAt" FROM synchronization_events WHERE entity_id = $1`, [id]);
    const attachment = kind === 'oos' ? (await this.ds.query(`SELECT id, mime_type AS "mimeType", size_bytes AS "sizeBytes", sha256, captured_at AS "capturedAt", uploaded_at AS "uploadedAt", scan_status AS "scanStatus", capture_source AS "captureSource" FROM attachments WHERE id = $1`, [row.attachmentId]))[0] : null;
    return { ...row, corrections, comments, sync: sync[0] ?? null, attachment };
  }

  async flag(kind: Kind, id: string, flagged: boolean, reason: string | undefined, actor: AuthUser) {
    await this.get(kind, id, actor);
    if (flagged && (!reason || reason.trim().length < 3)) throw new AppException('VALIDATION_FAILED', { reason: 'reason required' });
    await this.ds.query(`UPDATE ${TABLE[kind]} SET flagged = $2, flag_reason = $3, flagged_by = $4, flagged_at = now() WHERE id = $1`, [id, flagged, flagged ? reason : null, actor.id]);
    await this.audit.log({ actor, action: flagged ? 'TRANSACTION_FLAGGED' : 'TRANSACTION_UNFLAGGED', entityType: kind, entityId: id, reason });
    return { id, flagged };
  }

  /** Non-destructive correction: a new correction record; the original row is never changed (DB trigger enforced). */
  async correct(kind: Kind, id: string, dto: { correctionType: CorrectionType; quantity?: number; reason: string }, actor: AuthUser) {
    const tx = await this.get(kind, id, actor);
    if (!dto.reason || dto.reason.trim().length < 5) throw new AppException('VALIDATION_FAILED', { reason: 'reason (min 5 chars) required' });
    if (dto.correctionType === CorrectionType.QUANTITY_CORRECTION) {
      if (kind !== 'stock') throw new AppException('VALIDATION_FAILED', { correctionType: 'quantity correction only for stock' });
      if (typeof dto.quantity !== 'number' || dto.quantity < 0) throw new AppException('NEGATIVE_QUANTITY');
    }
    return this.ds.transaction(async (em) => {
      const prev = dto.correctionType === CorrectionType.QUANTITY_CORRECTION ? { quantity: tx.correctedQuantity ?? tx.quantity } : { countsForKpi: tx.countsForKpi };
      const next = dto.correctionType === CorrectionType.QUANTITY_CORRECTION ? { quantity: dto.quantity } : { countsForKpi: false };
      const c = await em.getRepository(CorrectionTransaction).save({ originalType: kind.toUpperCase() as 'STOCK' | 'OOS', originalId: id, correctionType: dto.correctionType, previousValues: prev, correctedValues: next, reason: dto.reason, createdBy: actor.id });
      if (dto.correctionType === CorrectionType.INVALIDATE) await em.query(`UPDATE ${TABLE[kind]} SET counts_for_kpi = false WHERE id = $1`, [id]);
      await this.audit.log({ actor, action: 'TRANSACTION_CORRECTED', entityType: kind, entityId: id, previousState: prev, newState: next, reason: dto.reason }, em);
      return { id: c.id };
    });
  }

  async decide(kind: Kind, id: string, decision: 'ACCEPT' | 'REJECT', note: string, actor: AuthUser) {
    const tx = await this.get(kind, id, actor);
    if (tx.status !== TxStatus.REQUIRES_REVIEW) throw new AppException('CONFLICT', { reason: 'not awaiting review' });
    if (!note || note.trim().length < 3) throw new AppException('VALIDATION_FAILED', { note: 'review note required' });
    const status = decision === 'ACCEPT' ? TxStatus.ACCEPTED : TxStatus.REJECTED;
    await this.ds.transaction(async (em) => {
      await em.query(`UPDATE ${TABLE[kind]} SET status = $2::varchar, accepted_at = CASE WHEN $2::varchar = 'ACCEPTED' THEN now() ELSE NULL END, flagged = true, flag_reason = $3, flagged_by = $4, flagged_at = now() WHERE id = $1`,
        [id, status, `REVIEWED ${decision}: ${note}`, actor.id]);
      await em.query(`UPDATE synchronization_events SET status = $2, reviewed_by = $3, reviewed_at = now(), review_note = $4 WHERE entity_id = $1`, [id, status, actor.id, note]);
      await this.audit.log({ actor, action: 'TRANSACTION_REVIEWED', entityType: kind, entityId: id, previousState: { status: tx.status }, newState: { status }, reason: note }, em);
    });
    return { id, status };
  }

  async decideVisit(id: string, decision: 'ACCEPT' | 'REJECT', note: string, actor: AuthUser) {
    const [v] = await this.ds.query(`SELECT id, coordinator_id, verification_status FROM visits WHERE id = $1`, [id]);
    if (!v) throw new AppException('NOT_FOUND');
    await this.scope.assertCoordinator(actor, v.coordinator_id);
    if (v.verification_status !== 'REQUIRES_REVIEW') throw new AppException('CONFLICT', { reason: 'not awaiting review' });
    const status = decision === 'ACCEPT' ? 'VERIFIED' : 'REJECTED';
    await this.ds.query(`UPDATE visits SET verification_status = $2, notes = concat_ws(E'\\n', notes, $3::text) WHERE id = $1`, [id, status, `[review] ${note}`]);
    await this.audit.log({ actor, action: 'VISIT_REVIEWED', entityType: 'visit', entityId: id, newState: { status }, reason: note });
    return { id, status };
  }

  async decideSecurityEvent(id: string, decision: 'REVIEWED' | 'DISMISSED', note: string, actor: AuthUser) {
    const [e] = await this.ds.query(`SELECT id, user_id FROM security_events WHERE id = $1`, [id]);
    if (!e) throw new AppException('NOT_FOUND');
    if (e.user_id) await this.scope.assertCoordinator(actor, e.user_id);
    await this.ds.query(`UPDATE security_events SET review_status = $2, reviewed_by = $3, review_note = $4 WHERE id = $1`, [id, decision, actor.id, note]);
    await this.audit.log({ actor, action: 'SECURITY_EVENT_REVIEWED', entityType: 'security_event', entityId: id, newState: { decision }, reason: note });
    return { id, decision };
  }

  /** Suspicious transaction review queue. */
  async reviewQueue(actor: AuthUser) {
    const p: unknown[] = [];
    const scope = await this.scope.sqlFilter(actor, 't.coordinator_id', p);
    const tx = (kind: Kind) => this.ds.query(`SELECT '${kind}' AS kind, ${this.select(kind)} FROM ${this.from(kind)} WHERE ${scope} AND (t.status = 'REQUIRES_REVIEW' OR (t.flagged AND t.flag_reason NOT LIKE 'REVIEWED%')) ORDER BY t.event_at DESC LIMIT 200`, p);
    const p2: unknown[] = [];
    const scope2 = await this.scope.sqlFilter(actor, 'v.coordinator_id', p2);
    const visits = await this.ds.query(`SELECT v.id, v.started_at AS "startedAt", v.risk_reasons AS "riskReasons", v.start_distance_m AS "startDistanceM", u.full_name_ar AS "coordinatorNameAr", u.full_name_en AS "coordinatorNameEn", b.name_ar AS "branchNameAr", b.name_en AS "branchNameEn"
      FROM visits v JOIN users u ON u.id = v.coordinator_id JOIN branches b ON b.id = v.branch_id WHERE ${scope2} AND v.verification_status = 'REQUIRES_REVIEW' ORDER BY v.started_at DESC LIMIT 200`, p2);
    const p3: unknown[] = [];
    const scope3 = await this.scope.sqlFilter(actor, 'e.user_id', p3);
    const security = await this.ds.query(`SELECT e.id, e.event_type AS "eventType", e.level, e.reasons, e.decision, e.created_at AS "createdAt", e.entity_type AS "entityType", e.entity_id AS "entityId",
        ST_Y(e.location) AS lat, ST_X(e.location) AS lng, u.full_name_ar AS "userNameAr", u.full_name_en AS "userNameEn"
      FROM security_events e LEFT JOIN users u ON u.id = e.user_id WHERE ${scope3} AND e.review_status = 'OPEN' AND e.level IN ('SUSPICIOUS','RESTRICTED') ORDER BY e.created_at DESC LIMIT 200`, p3);
    const syncRejected = await this.ds.query(`SELECT e.id, e.event_type AS "eventType", e.status, e.result_code AS code, e.result_message AS message, e.integrity_issues AS "integrityIssues", e.event_at AS "eventAt", e.received_at AS "receivedAt", u.full_name_ar AS "userNameAr", u.full_name_en AS "userNameEn"
      FROM synchronization_events e JOIN users u ON u.id = e.user_id WHERE ${scope3.replace('e.user_id', 'e.user_id')} AND (e.status = 'REJECTED' OR (e.status = 'REQUIRES_REVIEW' AND e.entity_id IS NULL)) AND e.received_at > now() - interval '14 days' ORDER BY e.received_at DESC LIMIT 200`, p3);
    return { stock: await tx('stock'), oos: await tx('oos'), visits, security, syncRejected };
  }

  async comments(entityType: string, entityId: string) {
    return this.ds.query(`SELECT c.id, c.body, c.created_at AS "createdAt", u.full_name_ar AS "authorNameAr", u.full_name_en AS "authorNameEn" FROM comments c JOIN users u ON u.id = c.author_id WHERE c.entity_type = $1 AND c.entity_id = $2 ORDER BY c.created_at`, [entityType, entityId]);
  }

  async addComment(entityType: string, entityId: string, body: string, actor: AuthUser) {
    if (!['stock', 'oos', 'visit', 'security_event', 'user', 'scheduled_visit'].includes(entityType)) throw new AppException('VALIDATION_FAILED', { entityType: 'unsupported' });
    if (!body?.trim()) throw new AppException('VALIDATION_FAILED', { body: 'required' });
    const c = await this.ds.getRepository(Comment).save({ entityType, entityId, authorId: actor.id, body: body.trim().slice(0, 2000) });
    await this.audit.log({ actor, action: 'COMMENT_ADDED', entityType, entityId, newState: { commentId: c.id } });
    return { id: c.id };
  }

  /** Latest effective stock per SKU at a branch (corrections applied, invalidated excluded) plus latest OOS. */
  async branchStock(branchId: string) {
    return this.ds.query(
      `WITH latest_stock AS (
         SELECT DISTINCT ON (t.sku_id) t.sku_id, t.event_at, COALESCE((SELECT (c.corrected_values->>'quantity')::float FROM correction_transactions c WHERE c.original_type = 'STOCK' AND c.original_id = t.id AND c.correction_type = 'QUANTITY_CORRECTION' ORDER BY c.created_at DESC LIMIT 1), t.quantity::float) AS qty, t.unit_code
           FROM stock_transactions t WHERE t.branch_id = $1 AND t.status = 'ACCEPTED' AND t.counts_for_kpi ORDER BY t.sku_id, t.event_at DESC),
       latest_oos AS (
         SELECT DISTINCT ON (o.sku_id) o.sku_id, o.event_at, o.reason, o.oos_type FROM oos_records o WHERE o.branch_id = $1 AND o.status = 'ACCEPTED' AND o.counts_for_kpi ORDER BY o.sku_id, o.event_at DESC)
       SELECT s.id AS "skuId", s.sku_code AS "skuCode", p.name_ar AS "productNameAr", p.name_en AS "productNameEn", c.name_ar AS "categoryNameAr", c.name_en AS "categoryNameEn",
              ls.qty AS quantity, ls.unit_code AS "unitCode", ls.event_at AS "stockAt", lo.event_at AS "oosAt", lo.reason AS "oosReason", lo.oos_type AS "oosType",
              CASE WHEN lo.event_at IS NOT NULL AND (ls.event_at IS NULL OR lo.event_at >= ls.event_at) THEN lo.oos_type
                   WHEN ls.qty = 0 THEN 'ZERO_PHYSICAL_STOCK' WHEN ls.qty > 0 THEN 'AVAILABLE' ELSE 'NOT_CHECKED' END AS "currentStatus"
         FROM skus s JOIN products p ON p.id = s.product_id JOIN product_categories c ON c.id = p.category_id
         LEFT JOIN latest_stock ls ON ls.sku_id = s.id LEFT JOIN latest_oos lo ON lo.sku_id = s.id
        WHERE s.status = 'ACTIVE' AND s.deleted_at IS NULL ORDER BY c.code, s.sku_code`, [branchId]);
  }

  /** Availability of one SKU across branches (latest status per branch). */
  async skuAvailability(skuId: string, actor: AuthUser) {
    const p: unknown[] = [skuId];
    const areas = await this.scope.areaIds(actor);
    let w = 'b.deleted_at IS NULL AND b.status = \'ACTIVE\'';
    if (areas) { p.push(areas); w += ` AND b.area_id = ANY($2::uuid[])`; }
    return this.ds.query(
      `SELECT b.id AS "branchId", b.code AS "branchCode", b.name_ar AS "branchNameAr", b.name_en AS "branchNameEn", a.name_ar AS "areaNameAr", a.name_en AS "areaNameEn",
              ls.qty AS quantity, ls.unit_code AS "unitCode", ls.event_at AS "stockAt", lo.event_at AS "oosAt", lo.oos_type AS "oosType", lo.reason AS "oosReason",
              CASE WHEN lo.event_at IS NOT NULL AND (ls.event_at IS NULL OR lo.event_at >= ls.event_at) THEN lo.oos_type
                   WHEN ls.qty = 0 THEN 'ZERO_PHYSICAL_STOCK' WHEN ls.qty > 0 THEN 'AVAILABLE' ELSE 'NOT_CHECKED' END AS "currentStatus"
         FROM branches b JOIN areas a ON a.id = b.area_id
         LEFT JOIN LATERAL (SELECT COALESCE((SELECT (c.corrected_values->>'quantity')::float FROM correction_transactions c WHERE c.original_type = 'STOCK' AND c.original_id = t.id AND c.correction_type = 'QUANTITY_CORRECTION' ORDER BY c.created_at DESC LIMIT 1), t.quantity::float) AS qty, t.unit_code, t.event_at
           FROM stock_transactions t WHERE t.branch_id = b.id AND t.sku_id = $1 AND t.status = 'ACCEPTED' AND t.counts_for_kpi ORDER BY t.event_at DESC LIMIT 1) ls ON true
         LEFT JOIN LATERAL (SELECT o.event_at, o.oos_type, o.reason FROM oos_records o WHERE o.branch_id = b.id AND o.sku_id = $1 AND o.status = 'ACCEPTED' AND o.counts_for_kpi ORDER BY o.event_at DESC LIMIT 1) lo ON true
        WHERE ${w} ORDER BY a.code, b.code`, p);
  }
}
