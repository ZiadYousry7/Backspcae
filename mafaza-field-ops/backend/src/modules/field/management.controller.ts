import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { DataSource } from 'typeorm';
import { AuditService } from '../../common/audit/audit.service';
import { AuthUser, CurrentUser, RequirePermissions } from '../../common/auth/decorators';
import { AppException } from '../../common/errors';
import { paged } from '../../common/pagination';
import { ScopeService } from '../../common/scope/scope.service';
import { ExportSpec, toCsv, toPdf, toXlsx } from '../reports/export';
import { InventoryService } from './inventory.service';
import {
  AdditionalVisitDto, AlertQueryDto, ApprovalDecisionDto, CommentDto, CopyPlanDto, CorrectionDto, CreatePlanDto, ReviewDecisionDto, FlagDto,
  PlanQueryDto, RescheduleDto, SecurityDecisionDto, SessionQueryDto, TxQueryDto, VisitExceptionDto,
} from './management.dto';
import { VisitPlansService } from './visit-plans.service';

type Kind = 'stock' | 'oos';
const kindOf = (k: string): Kind => { if (k !== 'stock' && k !== 'oos') throw new AppException('NOT_FOUND'); return k; };
const VIEW: Record<Kind, string> = { stock: 'stock.view', oos: 'oos.view' };

/** Sends an export (xlsx/csv/pdf) with an audit entry. */
export async function sendExport(res: Response, audit: AuditService, actor: AuthUser, format: string, name: string, spec: ExportSpec) {
  let buf: Buffer;
  if (format === 'xlsx') { buf = await toXlsx(spec); res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); }
  else if (format === 'csv') { buf = toCsv(spec); res.setHeader('Content-Type', 'text/csv; charset=utf-8'); }
  else if (format === 'pdf') { buf = await toPdf(spec); res.setHeader('Content-Type', 'application/pdf'); }
  else throw new AppException('VALIDATION_FAILED', { format: 'xlsx|csv|pdf' });
  res.setHeader('Content-Disposition', `attachment; filename="${name}.${format}"`);
  await audit.log({ actor, action: 'DATA_EXPORTED', entityType: 'export', entityId: name, newState: { format, rows: spec.rows.length, filters: spec.filters } });
  res.end(buf);
}

/** Inventory (stock + OOS) management: lists, detail, flags, corrections, reviews, exports. */
@ApiTags('inventory') @ApiBearerAuth()
@Controller()
export class InventoryController {
  constructor(private inv: InventoryService, private audit: AuditService, private scope: ScopeService, private ds: DataSource) {}

  private need(u: AuthUser, perm: string) { if (!u.permissions.has(perm)) throw new AppException('FORBIDDEN', { missing: [perm] }); }

  @Get('transactions/:kind') @RequirePermissions('web.access')
  async list(@Param('kind') k: string, @Query() q: TxQueryDto, @CurrentUser() u: AuthUser, @Res({ passthrough: true }) res: Response) {
    const kind = kindOf(k);
    this.need(u, VIEW[kind]);
    if (!q.format || q.format === 'json') return this.inv.list(kind, q, u);
    this.need(u, 'reports.export');
    const rows = await this.inv.exportRows(kind, q, u);
    const common = [
      { key: 'eventAt', header: 'Event Time (Cairo)', format: 'datetime' as const, width: 16 }, { key: 'employeeId', header: 'Employee ID' }, { key: 'coordinatorNameAr', header: 'المنسق', width: 18 },
      { key: 'branchCode', header: 'Branch Code' }, { key: 'branchNameAr', header: 'الفرع', width: 20 }, { key: 'areaNameEn', header: 'Area' }, { key: 'skuCode', header: 'SKU', width: 14 },
      { key: 'productNameAr', header: 'المنتج', width: 20 }, { key: 'productNameEn', header: 'Product', width: 20 },
    ];
    const specific = kind === 'stock'
      ? [{ key: 'quantity', header: 'Quantity', format: 'number' as const }, { key: 'correctedQuantity', header: 'Corrected Qty', format: 'number' as const }, { key: 'unitCode', header: 'Unit' }]
      : [{ key: 'reason', header: 'Reason', width: 18 }, { key: 'oosType', header: 'OOS Type', width: 18 }];
    const tail = [{ key: 'status', header: 'Status' }, { key: 'offline', header: 'Offline' }, { key: 'riskLevel', header: 'Risk' }, { key: 'flagged', header: 'Flagged' }, { key: 'distanceToBranchM', header: 'Distance (m)', format: 'number' as const }];
    const { format, page, pageSize, ...filters } = q;
    void page; void pageSize;
    await sendExport(res, this.audit, u, format, `mafaza-${kind}-${new Date().toISOString().slice(0, 10)}`, {
      title: kind === 'stock' ? 'Stock Transactions' : 'Out-of-Stock Records', filters, rows, columns: [...common, ...specific, ...tail],
    });
    return undefined;
  }

  @Get('transactions/:kind/:id') @RequirePermissions('web.access')
  get(@Param('kind') k: string, @Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { const kind = kindOf(k); this.need(u, VIEW[kind]); return this.inv.get(kind, id, u); }

  @Post('transactions/:kind/:id/flag') @HttpCode(200) @RequirePermissions('reviews.manage')
  flag(@Param('kind') k: string, @Param('id', ParseUUIDPipe) id: string, @Body() d: FlagDto, @CurrentUser() u: AuthUser) { return this.inv.flag(kindOf(k), id, d.flagged, d.reason, u); }

  @Post('transactions/:kind/:id/corrections') @RequirePermissions('stock.correct')
  correct(@Param('kind') k: string, @Param('id', ParseUUIDPipe) id: string, @Body() d: CorrectionDto, @CurrentUser() u: AuthUser) { return this.inv.correct(kindOf(k), id, d, u); }

  @Post('transactions/:kind/:id/decision') @HttpCode(200) @RequirePermissions('reviews.manage')
  decide(@Param('kind') k: string, @Param('id', ParseUUIDPipe) id: string, @Body() d: ReviewDecisionDto, @CurrentUser() u: AuthUser) { return this.inv.decide(kindOf(k), id, d.decision, d.note, u); }

  @Post('visits/:id/decision') @HttpCode(200) @RequirePermissions('reviews.manage')
  decideVisit(@Param('id', ParseUUIDPipe) id: string, @Body() d: ReviewDecisionDto, @CurrentUser() u: AuthUser) { return this.inv.decideVisit(id, d.decision, d.note, u); }

  @Post('security-events/:id/decision') @HttpCode(200) @RequirePermissions('reviews.manage')
  decideSecurity(@Param('id', ParseUUIDPipe) id: string, @Body() d: SecurityDecisionDto, @CurrentUser() u: AuthUser) { return this.inv.decideSecurityEvent(id, d.decision, d.note, u); }

  @Get('reviews/queue') @RequirePermissions('reviews.manage')
  queue(@CurrentUser() u: AuthUser) { return this.inv.reviewQueue(u); }

  @Get('comments') @RequirePermissions('web.access')
  comments(@Query('entityType') t: string, @Query('entityId', ParseUUIDPipe) id: string) { return this.inv.comments(t, id); }

  @Post('comments') @RequirePermissions('comments.create')
  addComment(@Body() d: CommentDto, @CurrentUser() u: AuthUser) { return this.inv.addComment(d.entityType, d.entityId, d.body, u); }

  @Get('inventory/branches/:id') @RequirePermissions('stock.view')
  async branchStock(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    const areas = await this.scope.areaIds(u);
    if (areas) {
      const [b] = await this.ds.query(`SELECT area_id FROM branches WHERE id = $1`, [id]);
      if (!b || !areas.includes(b.area_id)) throw new AppException('FORBIDDEN', { reason: 'branch outside your scope' });
    }
    return this.inv.branchStock(id);
  }

  @Get('inventory/skus/:id') @RequirePermissions('stock.view')
  skuAvailability(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.inv.skuAvailability(id, u); }
}

/** Visit planning, visit detail and work sessions (management side). */
@ApiTags('visits') @ApiBearerAuth()
@Controller()
export class VisitsController {
  constructor(private plans: VisitPlansService) {}

  @Get('scheduled-visits') @RequirePermissions('visits.view')
  list(@Query() q: PlanQueryDto, @CurrentUser() u: AuthUser) { return this.plans.list(q, u); }

  @Post('visit-plans') @RequirePermissions('visits.manage')
  create(@Body() d: CreatePlanDto, @CurrentUser() u: AuthUser) { return this.plans.create(d, u); }

  @Post('visit-plans/copy') @RequirePermissions('visits.manage')
  copy(@Body() d: CopyPlanDto, @CurrentUser() u: AuthUser) { return this.plans.copy(d, u); }

  @Post('scheduled-visits/additional') @RequirePermissions('visits.manage')
  additional(@Body() d: AdditionalVisitDto, @CurrentUser() u: AuthUser) { return this.plans.addAdditional(d, u); }

  @Post('scheduled-visits/:id/reschedule') @HttpCode(200) @RequirePermissions('visits.manage')
  reschedule(@Param('id', ParseUUIDPipe) id: string, @Body() d: RescheduleDto, @CurrentUser() u: AuthUser) { return this.plans.reschedule(id, d, u); }

  @Post('scheduled-visits/:id/exception') @RequirePermissions('visits.manage')
  exception(@Param('id', ParseUUIDPipe) id: string, @Body() d: VisitExceptionDto, @CurrentUser() u: AuthUser) { return this.plans.recordException(id, d, u); }

  @Post('approvals/:id/visit-exception') @HttpCode(200) @RequirePermissions('visits.manage')
  decideException(@Param('id', ParseUUIDPipe) id: string, @Body() d: ApprovalDecisionDto, @CurrentUser() u: AuthUser) { return this.plans.decideException(id, d.decision, d.note, u); }

  @Get('visits/:id') @RequirePermissions('visits.view')
  detail(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.plans.detail(id, u); }

  @Get('sessions') @RequirePermissions('tracking.view')
  sessions(@Query() q: SessionQueryDto, @CurrentUser() u: AuthUser) { return this.plans.sessions(q, u); }
}

/** Alerts (management) and per-user in-app notifications. */
@ApiTags('alerts') @ApiBearerAuth()
@Controller()
export class AlertsController {
  constructor(private ds: DataSource, private scope: ScopeService, private audit: AuditService) {}

  @Get('alerts') @RequirePermissions('alerts.view')
  async list(@Query() q: AlertQueryDto, @CurrentUser() u: AuthUser) {
    const p: unknown[] = [];
    const ids = await this.scope.coordinatorIds(u);
    const w = ['TRUE'];
    if (ids) { p.push(ids); w.push(`(a.subject_user_id IS NULL OR a.subject_user_id = ANY($${p.length}::uuid[]))`); }
    if (q.status) { p.push(q.status); w.push(`a.status = $${p.length}`); }
    if (q.type) { p.push(q.type); w.push(`a.type = $${p.length}`); }
    if (q.severity) { p.push(q.severity); w.push(`a.severity = $${p.length}`); }
    const [{ count }] = await this.ds.query(`SELECT count(*)::int AS count FROM alerts a WHERE ${w.join(' AND ')}`, p);
    p.push(q.pageSize, (q.page - 1) * q.pageSize);
    const items = await this.ds.query(
      `SELECT a.id, a.type, a.severity, a.title_ar AS "titleAr", a.title_en AS "titleEn", a.message, a.status, a.entity_type AS "entityType", a.entity_id AS "entityId",
              a.subject_user_id AS "subjectUserId", u.full_name_ar AS "subjectNameAr", u.full_name_en AS "subjectNameEn", a.created_at AS "createdAt", a.acknowledged_at AS "acknowledgedAt"
         FROM alerts a LEFT JOIN users u ON u.id = a.subject_user_id WHERE ${w.join(' AND ')} ORDER BY a.created_at DESC LIMIT $${p.length - 1} OFFSET $${p.length}`, p);
    return paged(items, count, q);
  }

  private async setStatus(id: string, status: 'ACKNOWLEDGED' | 'RESOLVED', u: AuthUser) {
    const [a] = await this.ds.query(`SELECT id, subject_user_id FROM alerts WHERE id = $1`, [id]);
    if (!a) throw new AppException('NOT_FOUND');
    if (a.subject_user_id) await this.scope.assertCoordinator(u, a.subject_user_id);
    await this.ds.query(`UPDATE alerts SET status = $2, acknowledged_by = COALESCE(acknowledged_by, $3), acknowledged_at = COALESCE(acknowledged_at, now()) WHERE id = $1`, [id, status, u.id]);
    await this.audit.log({ actor: u, action: `ALERT_${status}`, entityType: 'alert', entityId: id });
    return { id, status };
  }
  @Post('alerts/:id/acknowledge') @HttpCode(200) @RequirePermissions('alerts.manage')
  ack(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.setStatus(id, 'ACKNOWLEDGED', u); }
  @Post('alerts/:id/resolve') @HttpCode(200) @RequirePermissions('alerts.manage')
  resolve(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.setStatus(id, 'RESOLVED', u); }

  // ---- notifications: every authenticated user, own rows only
  @Get('notifications')
  async notifications(@Query() q: AlertQueryDto, @CurrentUser() u: AuthUser) {
    const [{ count }] = await this.ds.query(`SELECT count(*)::int AS count FROM notifications WHERE recipient_id = $1`, [u.id]);
    const items = await this.ds.query(
      `SELECT id, type, severity, title_ar AS "titleAr", title_en AS "titleEn", body, data, read_at AS "readAt", created_at AS "createdAt"
         FROM notifications WHERE recipient_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`, [u.id, q.pageSize, (q.page - 1) * q.pageSize]);
    return paged(items, count, q);
  }
  @Get('notifications/unread-count')
  async unread(@CurrentUser() u: AuthUser) {
    const [{ n }] = await this.ds.query(`SELECT count(*)::int AS n FROM notifications WHERE recipient_id = $1 AND read_at IS NULL`, [u.id]);
    return { unread: n };
  }
  @Post('notifications/:id/read') @HttpCode(200)
  async read(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    await this.ds.query(`UPDATE notifications SET read_at = now() WHERE id = $1 AND recipient_id = $2 AND read_at IS NULL`, [id, u.id]);
    return { id };
  }
  @Post('notifications/read-all') @HttpCode(200)
  async readAll(@CurrentUser() u: AuthUser) {
    const r = await this.ds.query(`UPDATE notifications SET read_at = now() WHERE recipient_id = $1 AND read_at IS NULL`, [u.id]);
    return { updated: r[1] ?? 0 };
  }
}
