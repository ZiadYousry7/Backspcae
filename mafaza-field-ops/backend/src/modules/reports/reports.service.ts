import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuthUser } from '../../common/auth/decorators';
import { AppException } from '../../common/errors';
import { ScopeService } from '../../common/scope/scope.service';
import { SettingsService } from '../../common/settings/settings.service';
import { addDays, endOfLocalDayUtc, localDate, startOfLocalDayUtc } from '../../common/time';
import { checkEligibility, pickSchedule } from '../../common/risk/schedule-eligibility';
import { ScheduleException, WorkSchedule } from '../../database/entities';
import { ExportSpec } from './export';

export interface ReportFilters {
  from?: string; to?: string; areaId?: string; coordinatorId?: string; supervisorId?: string; branchId?: string; categoryId?: string; skuId?: string; productId?: string;
}

const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 1000) / 10 : null);

/**
 * Official KPI definitions (see docs/REPORTING.md):
 *   A "check" = the latest accepted, KPI-eligible record per (verified visit, SKU) from stock + OOS.
 *   AVAILABLE = stock qty > 0 (after corrections); ZERO_STOCK = qty 0 or OOS ZERO_PHYSICAL_STOCK;
 *   NOT_FOR_SALE = OOS NOT_AVAILABLE_FOR_SALE; NOT_LISTED = OOS NOT_LISTED (reported separately, not in denominator).
 *   Total Valid Checks = AVAILABLE + ZERO_STOCK + NOT_FOR_SALE
 *   Availability Rate = AVAILABLE / Total Valid Checks x 100;  OOS Rate = (ZERO_STOCK + NOT_FOR_SALE) / Total Valid Checks x 100
 *   Invalid (rejected / under review), invalidated (correction), duplicate and unverified-visit records are excluded.
 */
@Injectable()
export class ReportsService {
  constructor(private ds: DataSource, private scope: ScopeService, private settings: SettingsService) {}

  private range(f: ReportFilters) {
    const to = f.to ?? localDate();
    const from = f.from ?? addDays(to, -6);
    if (from > to) throw new AppException('VALIDATION_FAILED', { range: 'from > to' });
    if (addDays(from, 366) < to) throw new AppException('VALIDATION_FAILED', { range: 'max 366 days' });
    return { from, to, fromTs: startOfLocalDayUtc(from), toTs: endOfLocalDayUtc(to) };
  }

  /** Shared CTE producing de-duplicated KPI checks with all filter dimensions. */
  private async checksCte(f: ReportFilters, actor: AuthUser, p: unknown[]) {
    const r = this.range(f);
    p.push(r.fromTs, r.toTs);
    const w = [await this.scope.sqlFilter(actor, 'c.coordinator_id', p)];
    const add = (sql: string, v: unknown) => { p.push(v); w.push(sql.replace('?', `$${p.length}`)); };
    if (f.areaId) add('b.area_id = ?', f.areaId);
    if (f.coordinatorId) add('c.coordinator_id = ?', f.coordinatorId);
    if (f.supervisorId) add('u.supervisor_id = ?', f.supervisorId);
    if (f.branchId) add('c.branch_id = ?', f.branchId);
    if (f.skuId) add('c.sku_id = ?', f.skuId);
    if (f.productId) add('s.product_id = ?', f.productId);
    if (f.categoryId) add('pr.category_id = ?', f.categoryId);
    return `
      ev AS (
        SELECT t.visit_id, t.sku_id, t.branch_id, t.coordinator_id, t.event_at,
               CASE WHEN COALESCE((SELECT (x.corrected_values->>'quantity')::numeric FROM correction_transactions x WHERE x.original_type = 'STOCK' AND x.original_id = t.id AND x.correction_type = 'QUANTITY_CORRECTION' ORDER BY x.created_at DESC LIMIT 1), t.quantity) > 0
                    THEN 'AVAILABLE' ELSE 'ZERO_STOCK' END AS cat
          FROM stock_transactions t JOIN visits v ON v.id = t.visit_id AND v.verification_status = 'VERIFIED'
         WHERE t.status = 'ACCEPTED' AND t.counts_for_kpi AND t.event_at BETWEEN $1 AND $2
        UNION ALL
        SELECT o.visit_id, o.sku_id, o.branch_id, o.coordinator_id, o.event_at,
               CASE o.oos_type WHEN 'ZERO_PHYSICAL_STOCK' THEN 'ZERO_STOCK' WHEN 'NOT_AVAILABLE_FOR_SALE' THEN 'NOT_FOR_SALE' ELSE 'NOT_LISTED' END
          FROM oos_records o JOIN visits v ON v.id = o.visit_id AND v.verification_status = 'VERIFIED'
         WHERE o.status = 'ACCEPTED' AND o.counts_for_kpi AND o.event_at BETWEEN $1 AND $2),
      dedup AS (SELECT DISTINCT ON (visit_id, sku_id) * FROM ev ORDER BY visit_id, sku_id, event_at DESC),
      checks AS (
        SELECT c.* FROM dedup c JOIN branches b ON b.id = c.branch_id JOIN users u ON u.id = c.coordinator_id JOIN skus s ON s.id = c.sku_id JOIN products pr ON pr.id = s.product_id
         WHERE ${w.join(' AND ')})`;
  }

  private kpi(r: { available: number; zero_stock: number; not_for_sale: number; not_listed: number }) {
    const total = r.available + r.zero_stock + r.not_for_sale;
    const oos = r.zero_stock + r.not_for_sale;
    return { totalChecks: total, availableChecks: r.available, oosChecks: oos, zeroStockChecks: r.zero_stock, notForSaleChecks: r.not_for_sale, notListedChecks: r.not_listed, availabilityRate: pct(r.available, total), oosRate: pct(oos, total) };
  }

  private catSums = `count(*) FILTER (WHERE cat = 'AVAILABLE')::int AS available, count(*) FILTER (WHERE cat = 'ZERO_STOCK')::int AS zero_stock,
                     count(*) FILTER (WHERE cat = 'NOT_FOR_SALE')::int AS not_for_sale, count(*) FILTER (WHERE cat = 'NOT_LISTED')::int AS not_listed`;

  /** Coordinators in scope after filters. */
  private async coordinators(f: ReportFilters, actor: AuthUser) {
    const p: unknown[] = [];
    const w = [`u.user_type = 'COORDINATOR'`, 'u.deleted_at IS NULL', await this.scope.sqlFilter(actor, 'u.id', p)];
    if (f.coordinatorId) { p.push(f.coordinatorId); w.push(`u.id = $${p.length}`); }
    if (f.supervisorId) { p.push(f.supervisorId); w.push(`u.supervisor_id = $${p.length}`); }
    if (f.areaId) { p.push(f.areaId); w.push(`EXISTS (SELECT 1 FROM area_assignments x WHERE x.user_id = u.id AND x.area_id = $${p.length} AND x.effective_to IS NULL)`); }
    return this.ds.query(`SELECT u.id, u.employee_id AS "employeeId", u.full_name_ar AS "nameAr", u.full_name_en AS "nameEn", u.status,
      (SELECT a.name_ar FROM area_assignments x JOIN areas a ON a.id = x.area_id WHERE x.user_id = u.id AND x.effective_to IS NULL AND x.assignment_role = 'COORDINATOR' LIMIT 1) AS "areaNameAr",
      (SELECT a.name_en FROM area_assignments x JOIN areas a ON a.id = x.area_id WHERE x.user_id = u.id AND x.effective_to IS NULL AND x.assignment_role = 'COORDINATOR' LIMIT 1) AS "areaNameEn",
      s.full_name_ar AS "supervisorNameAr" FROM users u LEFT JOIN users s ON s.id = u.supervisor_id WHERE ${w.join(' AND ')} ORDER BY u.full_name_ar`, p) as Promise<any[]>;
  }

  /** Per coordinator per day: was it a scheduled working day, did they log in / start a session, on time? */
  private async compliance(coordIds: string[], from: string, to: string) {
    const byDay = new Map<string, { scheduled: number; worked: number }>();
    if (!coordIds.length) return Object.assign(new Map<string, { scheduled: number; worked: number; onTime: number }>(), { byDay });
    const schedules = await this.ds.getRepository(WorkSchedule).createQueryBuilder('s').where('s.coordinator_id IN (:...ids)', { ids: coordIds }).getMany();
    const exceptions = await this.ds.getRepository(ScheduleException).createQueryBuilder('e').where('e.date BETWEEN :from AND :to', { from, to }).getMany();
    const sessions: { user_id: string; d: string; first: Date }[] = await this.ds.query(
      `SELECT user_id, to_char(started_at AT TIME ZONE 'Africa/Cairo', 'YYYY-MM-DD') AS d, min(started_at) AS first FROM work_sessions
        WHERE user_id = ANY($1::uuid[]) AND started_at BETWEEN $2 AND $3 GROUP BY 1, 2`, [coordIds, startOfLocalDayUtc(from), endOfLocalDayUtc(to)]);
    const graceBefore = await this.settings.get<number>('schedule.grace_before_min');
    const out = new Map<string, { scheduled: number; worked: number; onTime: number }>();
    for (const id of coordIds) {
      const mine = schedules.filter((s) => s.coordinatorId === id).map((s) => ({ ...s, effectiveStart: String(s.effectiveStart).slice(0, 10), effectiveEnd: s.effectiveEnd ? String(s.effectiveEnd).slice(0, 10) : null }));
      const acc = { scheduled: 0, worked: 0, onTime: 0 };
      for (let d = from; d <= to; d = addDays(d, 1)) {
        const sched = pickSchedule(mine, d);
        const ex = exceptions.filter((e) => String(e.date).slice(0, 10) === d && (!e.coordinatorId || e.coordinatorId === id));
        const noonUtc = new Date(startOfLocalDayUtc(d).getTime() + 12 * 3600_000);
        const el = checkEligibility(sched, ex, noonUtc, 24 * 60, 24 * 60);
        if (!el.eligible || !el.window) continue;
        acc.scheduled++;
        const bd = byDay.get(d) ?? { scheduled: 0, worked: 0 };
        bd.scheduled++;
        byDay.set(d, bd);
        const s = sessions.find((x) => x.user_id === id && x.d === d);
        if (s) {
          acc.worked++;
          bd.worked++;
          const lateLimit = checkEligibility(sched, ex, new Date(s.first), graceBefore, 15);
          if (lateLimit.eligible) acc.onTime++;
        }
      }
      out.set(id, acc);
    }
    return Object.assign(out, { byDay });
  }

  // ------------------------------------------------------------------ Daily operations
  async daily(f: ReportFilters, actor: AuthUser) {
    const { from, to, fromTs, toTs } = this.range(f);
    const coords = await this.coordinators(f, actor);
    const ids = coords.map((c) => c.id);
    const comp = await this.compliance(ids, from, to);
    const p: unknown[] = [ids, fromTs, toTs];
    const pv: unknown[] = [ids, from, to];
    const byDay = (sql: string) => this.ds.query(sql, p) as Promise<{ d: string; n: number }[]>;
    const day = (col: string) => `to_char(${col} AT TIME ZONE 'Africa/Cairo', 'YYYY-MM-DD')`;
    const [sessions, stock, oos, geo, suspicious, visits, pending] = await Promise.all([
      byDay(`SELECT ${day('started_at')} AS d, count(DISTINCT user_id)::int AS n FROM work_sessions WHERE user_id = ANY($1::uuid[]) AND started_at BETWEEN $2 AND $3 GROUP BY 1`),
      byDay(`SELECT ${day('event_at')} AS d, count(*)::int AS n FROM stock_transactions WHERE coordinator_id = ANY($1::uuid[]) AND event_at BETWEEN $2 AND $3 AND status = 'ACCEPTED' GROUP BY 1`),
      byDay(`SELECT ${day('event_at')} AS d, count(*)::int AS n FROM oos_records WHERE coordinator_id = ANY($1::uuid[]) AND event_at BETWEEN $2 AND $3 AND status = 'ACCEPTED' GROUP BY 1`),
      byDay(`SELECT ${day('created_at')} AS d, count(*)::int AS n FROM security_events WHERE user_id = ANY($1::uuid[]) AND created_at BETWEEN $2 AND $3 AND (event_type IN ('LOGIN_OUTSIDE_AREA','AREA_EXIT') OR reasons::text LIKE '%OUTSIDE_%') GROUP BY 1`),
      byDay(`SELECT ${day('created_at')} AS d, count(*)::int AS n FROM security_events WHERE user_id = ANY($1::uuid[]) AND created_at BETWEEN $2 AND $3 AND level IN ('SUSPICIOUS','RESTRICTED') GROUP BY 1`),
      this.ds.query(`SELECT to_char(scheduled_date, 'YYYY-MM-DD') AS d, count(*) FILTER (WHERE status NOT IN ('CANCELLED','RESCHEDULED'))::int AS planned, count(*) FILTER (WHERE status = 'COMPLETED')::int AS completed, count(*) FILTER (WHERE status = 'MISSED')::int AS missed
                     FROM scheduled_visits WHERE coordinator_id = ANY($1::uuid[]) AND scheduled_date BETWEEN $2 AND $3 GROUP BY 1`, pv) as Promise<{ d: string; planned: number; completed: number; missed: number }[]>,
      byDay(`SELECT ${day('received_at')} AS d, count(*)::int AS n FROM synchronization_events WHERE user_id = ANY($1::uuid[]) AND received_at BETWEEN $2 AND $3 AND status = 'REQUIRES_REVIEW' GROUP BY 1`),
    ]);
    const [{ pendingNow }] = await this.ds.query(`SELECT COALESCE(sum(pending_sync_count), 0)::int AS "pendingNow" FROM work_sessions WHERE user_id = ANY($1::uuid[]) AND status = 'ACTIVE'`, [ids]);
    const get = (arr: { d: string; n: number }[], d: string) => arr.find((x) => x.d === d)?.n ?? 0;
    const days: string[] = [];
    for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
    const rows = days.map((d) => {
      const { scheduled, worked } = comp.byDay.get(d) ?? { scheduled: 0, worked: 0 };
      const v = visits.find((x) => x.d === d) ?? { planned: 0, completed: 0, missed: 0 };
      return {
        date: d, activeCoordinators: get(sessions, d), scheduledCoordinators: scheduled, loggedInScheduled: worked, loginCompliance: pct(worked, scheduled),
        plannedVisits: v.planned, completedVisits: v.completed, missedVisits: v.missed, visitCompletionRate: pct(v.completed, v.planned),
        stockRecords: get(stock, d), oosRecords: get(oos, d), geoViolations: get(geo, d), suspiciousActivities: get(suspicious, d), quarantinedSyncEvents: get(pending, d),
      };
    }).reverse();
    const sum = (k: keyof (typeof rows)[number]) => rows.reduce((a, r) => a + (Number(r[k]) || 0), 0);
    const totals = {
      activeCoordinators: new Set((await this.ds.query(`SELECT DISTINCT user_id FROM work_sessions WHERE user_id = ANY($1::uuid[]) AND started_at BETWEEN $2 AND $3`, [ids, fromTs, toTs])).map((r: any) => r.user_id)).size,
      scheduledCoordinators: sum('scheduledCoordinators'), loggedInScheduled: sum('loggedInScheduled'), loginCompliance: pct(sum('loggedInScheduled'), sum('scheduledCoordinators')),
      plannedVisits: sum('plannedVisits'), completedVisits: sum('completedVisits'), missedVisits: sum('missedVisits'), visitCompletionRate: pct(sum('completedVisits'), sum('plannedVisits')),
      stockRecords: sum('stockRecords'), oosRecords: sum('oosRecords'), geoViolations: sum('geoViolations'), suspiciousActivities: sum('suspiciousActivities'),
      quarantinedSyncEvents: sum('quarantinedSyncEvents'), pendingSyncOnDevices: pendingNow,
    };
    return { report: 'daily-operations', from, to, timezone: 'Africa/Cairo', generatedAt: new Date().toISOString(), filters: f, totals, rows };
  }

  // ------------------------------------------------------------------ Coordinator performance
  async coordinatorPerformance(f: ReportFilters, actor: AuthUser) {
    const { from, to, fromTs, toTs } = this.range(f);
    const coords = await this.coordinators(f, actor);
    const ids = coords.map((c) => c.id);
    const comp = await this.compliance(ids, from, to);
    const stats = ids.length ? await this.ds.query(
      `SELECT u.id,
         (SELECT count(*)::int FROM scheduled_visits sv WHERE sv.coordinator_id = u.id AND sv.scheduled_date BETWEEN $2 AND $3 AND sv.status NOT IN ('CANCELLED','RESCHEDULED')) AS assigned,
         (SELECT count(*)::int FROM scheduled_visits sv WHERE sv.coordinator_id = u.id AND sv.scheduled_date BETWEEN $2 AND $3 AND sv.status = 'COMPLETED') AS completed,
         (SELECT count(*)::int FROM scheduled_visits sv WHERE sv.coordinator_id = u.id AND sv.scheduled_date BETWEEN $2 AND $3 AND sv.status = 'MISSED') AS missed,
         (SELECT round(avg(extract(epoch FROM v.completed_at - v.started_at) / 60)::numeric, 1)::float FROM visits v WHERE v.coordinator_id = u.id AND v.completed_at IS NOT NULL AND v.started_at BETWEEN $4 AND $5) AS "avgVisitMin",
         (SELECT count(*)::int FROM visits v WHERE v.coordinator_id = u.id AND v.is_late AND v.started_at BETWEEN $4 AND $5) AS "lateVisits",
         (SELECT count(*)::int FROM stock_transactions t WHERE t.coordinator_id = u.id AND t.event_at BETWEEN $4 AND $5 AND t.status = 'ACCEPTED') AS stock,
         (SELECT count(*)::int FROM oos_records o WHERE o.coordinator_id = u.id AND o.event_at BETWEEN $4 AND $5 AND o.status = 'ACCEPTED') AS oos,
         (SELECT count(*)::int FROM location_logs l WHERE l.user_id = u.id AND l.recorded_at BETWEEN $4 AND $5 AND l.inside_area IS NOT NULL) AS fixes,
         (SELECT count(*)::int FROM location_logs l WHERE l.user_id = u.id AND l.recorded_at BETWEEN $4 AND $5 AND l.inside_area) AS "fixesInside",
         (SELECT count(*)::int FROM stock_transactions t WHERE t.coordinator_id = u.id AND t.event_at BETWEEN $4 AND $5 AND (t.flagged OR t.status <> 'ACCEPTED'))
           + (SELECT count(*)::int FROM oos_records o WHERE o.coordinator_id = u.id AND o.event_at BETWEEN $4 AND $5 AND (o.flagged OR o.status <> 'ACCEPTED'))
           + (SELECT count(*)::int FROM synchronization_events e WHERE e.user_id = u.id AND e.received_at BETWEEN $4 AND $5 AND e.status = 'REJECTED') AS "dataQualityFlags"
       FROM users u WHERE u.id = ANY($1::uuid[])`, [ids, from, to, fromTs, toTs]) : [];
    const rows = coords.map((c) => {
      const s = stats.find((x: any) => x.id === c.id) ?? {};
      const cp = comp.get(c.id) ?? { scheduled: 0, worked: 0, onTime: 0 };
      return {
        coordinatorId: c.id, employeeId: c.employeeId, nameAr: c.nameAr, nameEn: c.nameEn, areaNameAr: c.areaNameAr, areaNameEn: c.areaNameEn, supervisorNameAr: c.supervisorNameAr,
        scheduledWorkingDays: cp.scheduled, daysWorked: cp.worked, onTimeDays: cp.onTime, loginCompliance: pct(cp.worked, cp.scheduled), onTimeRate: pct(cp.onTime, cp.scheduled),
        assignedVisits: s.assigned ?? 0, completedVisits: s.completed ?? 0, missedVisits: s.missed ?? 0, visitCompletionRate: pct(s.completed ?? 0, s.assigned ?? 0), lateVisits: s.lateVisits ?? 0,
        avgVisitDurationMin: s.avgVisitMin ?? null, stockTransactions: s.stock ?? 0, oosTransactions: s.oos ?? 0,
        locationCompliance: pct(s.fixesInside ?? 0, s.fixes ?? 0), locationFixes: s.fixes ?? 0, dataQualityFlags: s.dataQualityFlags ?? 0,
      };
    });
    return { report: 'coordinator-performance', from, to, timezone: 'Africa/Cairo', generatedAt: new Date().toISOString(), filters: f, rows };
  }

  // ------------------------------------------------------------------ Branch performance
  async branchPerformance(f: ReportFilters, actor: AuthUser) {
    const { from, to } = this.range(f);
    const p: unknown[] = [];
    const cte = await this.checksCte(f, actor, p);
    const areaScope = await this.scope.areaIds(actor);
    p.push(areaScope);
    const ai = p.length;
    const bw = [`b.deleted_at IS NULL`, `($${ai}::uuid[] IS NULL OR b.area_id = ANY($${ai}::uuid[]))`];
    if (f.areaId) { p.push(f.areaId); bw.push(`b.area_id = $${p.length}`); }
    if (f.branchId) { p.push(f.branchId); bw.push(`b.id = $${p.length}`); }
    p.push(from, to);
    const rows = await this.ds.query(
      `WITH ${cte}, agg AS (SELECT branch_id, ${this.catSums} FROM checks GROUP BY branch_id)
       SELECT b.id AS "branchId", b.code AS "branchCode", b.name_ar AS "branchNameAr", b.name_en AS "branchNameEn", b.chain, a.name_ar AS "areaNameAr", a.name_en AS "areaNameEn",
              (SELECT max(v.started_at) FROM visits v WHERE v.branch_id = b.id) AS "lastVisitAt",
              (SELECT count(*)::int FROM scheduled_visits sv WHERE sv.branch_id = b.id AND sv.scheduled_date BETWEEN $${p.length - 1} AND $${p.length} AND sv.status NOT IN ('CANCELLED','RESCHEDULED')) AS "plannedVisits",
              (SELECT count(*)::int FROM scheduled_visits sv WHERE sv.branch_id = b.id AND sv.scheduled_date BETWEEN $${p.length - 1} AND $${p.length} AND sv.status = 'COMPLETED') AS "completedVisits",
              COALESCE(g.available, 0) AS available, COALESCE(g.zero_stock, 0) AS zero_stock, COALESCE(g.not_for_sale, 0) AS not_for_sale, COALESCE(g.not_listed, 0) AS not_listed
         FROM branches b JOIN areas a ON a.id = b.area_id LEFT JOIN agg g ON g.branch_id = b.id
        WHERE ${bw.join(' AND ')} ORDER BY a.code, b.code`, p);
    const out = rows.map((r: any) => ({ branchId: r.branchId, branchCode: r.branchCode, branchNameAr: r.branchNameAr, branchNameEn: r.branchNameEn, chain: r.chain, areaNameAr: r.areaNameAr, areaNameEn: r.areaNameEn,
      lastVisitAt: r.lastVisitAt, plannedVisits: r.plannedVisits, completedVisits: r.completedVisits, ...this.kpi(r) }));
    return { report: 'branch-performance', from, to, timezone: 'Africa/Cairo', generatedAt: new Date().toISOString(), filters: f, totals: this.totalsOf(out), rows: out };
  }

  // ------------------------------------------------------------------ Product availability
  async productAvailability(f: ReportFilters, actor: AuthUser) {
    const { from, to } = this.range(f);
    const p: unknown[] = [];
    const cte = await this.checksCte(f, actor, p);
    const sw = ['s.deleted_at IS NULL'];
    if (f.skuId) { p.push(f.skuId); sw.push(`s.id = $${p.length}`); }
    if (f.productId) { p.push(f.productId); sw.push(`s.product_id = $${p.length}`); }
    if (f.categoryId) { p.push(f.categoryId); sw.push(`pr.category_id = $${p.length}`); }
    const rows = await this.ds.query(
      `WITH ${cte}, agg AS (SELECT sku_id, ${this.catSums}, count(DISTINCT branch_id)::int AS branches,
                                   count(DISTINCT branch_id) FILTER (WHERE cat IN ('ZERO_STOCK','NOT_FOR_SALE'))::int AS oos_branches FROM checks GROUP BY sku_id),
            dist AS (SELECT sku_id, json_agg(json_build_object('branchId', branch_id, 'branch', bn, 'oos', oos, 'checks', n) ORDER BY oos DESC, n DESC) AS distribution
                       FROM (SELECT c.sku_id, c.branch_id, b.name_ar AS bn, count(*) FILTER (WHERE c.cat IN ('ZERO_STOCK','NOT_FOR_SALE'))::int AS oos, count(*) FILTER (WHERE c.cat <> 'NOT_LISTED')::int AS n
                               FROM checks c JOIN branches b ON b.id = c.branch_id GROUP BY 1, 2, 3) x GROUP BY sku_id)
       SELECT s.id AS "skuId", s.sku_code AS "skuCode", pr.name_ar AS "productNameAr", pr.name_en AS "productNameEn", c.name_ar AS "categoryNameAr", c.name_en AS "categoryNameEn", pr.brand,
              COALESCE(g.available, 0) AS available, COALESCE(g.zero_stock, 0) AS zero_stock, COALESCE(g.not_for_sale, 0) AS not_for_sale, COALESCE(g.not_listed, 0) AS not_listed,
              COALESCE(g.branches, 0) AS "branchesChecked", COALESCE(g.oos_branches, 0) AS "branchesOos", COALESCE(d.distribution, '[]') AS distribution
         FROM skus s JOIN products pr ON pr.id = s.product_id JOIN product_categories c ON c.id = pr.category_id LEFT JOIN agg g ON g.sku_id = s.id LEFT JOIN dist d ON d.sku_id = s.id
        WHERE ${sw.join(' AND ')} ORDER BY c.code, s.sku_code`, p);
    const out = rows.map((r: any) => ({ skuId: r.skuId, skuCode: r.skuCode, productNameAr: r.productNameAr, productNameEn: r.productNameEn, categoryNameAr: r.categoryNameAr, categoryNameEn: r.categoryNameEn,
      brand: r.brand, branchesChecked: r.branchesChecked, branchesOos: r.branchesOos, distribution: r.distribution, ...this.kpi(r) }));
    return { report: 'product-availability', from, to, timezone: 'Africa/Cairo', generatedAt: new Date().toISOString(), filters: f, totals: this.totalsOf(out), rows: out };
  }

  private totalsOf(rows: ReturnType<ReportsService['kpi']>[]) {
    const s = (k: keyof ReturnType<ReportsService['kpi']>) => rows.reduce((a, r) => a + (Number(r[k]) || 0), 0);
    return { totalChecks: s('totalChecks'), availableChecks: s('availableChecks'), oosChecks: s('oosChecks'), zeroStockChecks: s('zeroStockChecks'), notForSaleChecks: s('notForSaleChecks'),
      notListedChecks: s('notListedChecks'), availabilityRate: pct(s('availableChecks'), s('totalChecks')), oosRate: pct(s('oosChecks'), s('totalChecks')) };
  }

  // ------------------------------------------------------------------ Dashboard
  async dashboard(actor: AuthUser, date?: string) {
    const d = date ?? localDate();
    const fromTs = startOfLocalDayUtc(d), toTs = endOfLocalDayUtc(d);
    const coords = await this.coordinators({}, actor);
    const ids = coords.map((c) => c.id);
    const stale = await this.settings.get<number>('tracking.stale_after_minutes');
    const [k] = await this.ds.query(
      `SELECT
        (SELECT count(*)::int FROM users WHERE id = ANY($1::uuid[]) AND status = 'ACTIVE') AS "activeCoordinators",
        (SELECT count(*)::int FROM work_sessions WHERE user_id = ANY($1::uuid[]) AND status = 'ACTIVE' AND expires_at > now()) AS "activeSessions",
        (SELECT count(*)::int FROM work_sessions WHERE user_id = ANY($1::uuid[]) AND status = 'ACTIVE' AND expires_at > now() AND last_location_at > now() - ($4 || ' minutes')::interval) AS "onlineCoordinators",
        (SELECT count(*)::int FROM work_sessions WHERE user_id = ANY($1::uuid[]) AND status = 'ACTIVE' AND expires_at > now() AND (last_location_at IS NULL OR last_location_at <= now() - ($4 || ' minutes')::interval)) AS "offlineCoordinators",
        (SELECT count(*)::int FROM scheduled_visits WHERE coordinator_id = ANY($1::uuid[]) AND scheduled_date = $5 AND status NOT IN ('CANCELLED','RESCHEDULED')) AS "scheduledVisits",
        (SELECT count(*)::int FROM scheduled_visits WHERE coordinator_id = ANY($1::uuid[]) AND scheduled_date = $5 AND status = 'COMPLETED') AS "completedVisits",
        (SELECT count(*)::int FROM scheduled_visits WHERE coordinator_id = ANY($1::uuid[]) AND scheduled_date = $5 AND status = 'IN_PROGRESS') AS "inProgressVisits",
        (SELECT count(*)::int FROM scheduled_visits WHERE coordinator_id = ANY($1::uuid[]) AND scheduled_date = $5 AND status = 'MISSED') AS "missedVisits",
        (SELECT count(*)::int FROM stock_transactions WHERE coordinator_id = ANY($1::uuid[]) AND event_at BETWEEN $2 AND $3 AND status = 'ACCEPTED') AS "stockTransactions",
        (SELECT count(*)::int FROM oos_records WHERE coordinator_id = ANY($1::uuid[]) AND event_at BETWEEN $2 AND $3 AND status = 'ACCEPTED') AS "oosTransactions",
        (SELECT COALESCE(sum(pending_sync_count), 0)::int FROM work_sessions WHERE user_id = ANY($1::uuid[]) AND status = 'ACTIVE') AS "pendingOnDevices",
        (SELECT count(*)::int FROM stock_transactions WHERE coordinator_id = ANY($1::uuid[]) AND status = 'REQUIRES_REVIEW')
          + (SELECT count(*)::int FROM oos_records WHERE coordinator_id = ANY($1::uuid[]) AND status = 'REQUIRES_REVIEW') AS "quarantined",
        (SELECT count(*)::int FROM security_events WHERE user_id = ANY($1::uuid[]) AND created_at BETWEEN $2 AND $3 AND (event_type IN ('LOGIN_OUTSIDE_AREA','AREA_EXIT') OR reasons::text LIKE '%OUTSIDE_%')) AS "geoViolations",
        (SELECT count(*)::int FROM security_events WHERE user_id = ANY($1::uuid[]) AND created_at BETWEEN $2 AND $3 AND level IN ('SUSPICIOUS','RESTRICTED')) AS "suspiciousActivities",
        (SELECT count(*)::int FROM alerts WHERE status = 'OPEN' AND (subject_user_id IS NULL OR subject_user_id = ANY($1::uuid[]))) AS "openAlerts"`,
      [ids, fromTs, toTs, String(stale), d]);
    const trend = await this.ds.query(
      `SELECT to_char(g::date, 'YYYY-MM-DD') AS date,
              (SELECT count(*)::int FROM scheduled_visits sv WHERE sv.coordinator_id = ANY($1::uuid[]) AND sv.scheduled_date = g::date AND sv.status NOT IN ('CANCELLED','RESCHEDULED')) AS planned,
              (SELECT count(*)::int FROM scheduled_visits sv WHERE sv.coordinator_id = ANY($1::uuid[]) AND sv.scheduled_date = g::date AND sv.status = 'COMPLETED') AS completed,
              (SELECT count(*)::int FROM stock_transactions t WHERE t.coordinator_id = ANY($1::uuid[]) AND (t.event_at AT TIME ZONE 'Africa/Cairo')::date = g::date AND t.status = 'ACCEPTED') AS stock,
              (SELECT count(*)::int FROM oos_records o WHERE o.coordinator_id = ANY($1::uuid[]) AND (o.event_at AT TIME ZONE 'Africa/Cairo')::date = g::date AND o.status = 'ACCEPTED') AS oos
         FROM generate_series($2::date - 6, $2::date, interval '1 day') g ORDER BY g`, [ids, d]);
    const topOos = await this.ds.query(
      `SELECT s.sku_code AS "skuCode", p.name_ar AS "productNameAr", p.name_en AS "productNameEn", count(*)::int AS n FROM oos_records o JOIN skus s ON s.id = o.sku_id JOIN products p ON p.id = s.product_id
        WHERE o.coordinator_id = ANY($1::uuid[]) AND o.event_at > now() - interval '7 days' AND o.status = 'ACCEPTED' AND o.oos_type <> 'NOT_LISTED' GROUP BY 1, 2, 3 ORDER BY n DESC LIMIT 5`, [ids]);
    const recentAlerts = await this.ds.query(`SELECT id, type, severity, title_ar AS "titleAr", title_en AS "titleEn", message, created_at AS "createdAt", status FROM alerts WHERE subject_user_id IS NULL OR subject_user_id = ANY($1::uuid[]) ORDER BY created_at DESC LIMIT 8`, [ids]);
    return { date: d, timezone: 'Africa/Cairo', generatedAt: new Date().toISOString(), totalCoordinators: ids.length, ...k, visitCompletionRate: pct(k.completedVisits, k.scheduledVisits), trend, topOos, recentAlerts };
  }

  // ------------------------------------------------------------------ export specs
  spec(kind: string, data: any): ExportSpec {
    const filters = { from: data.from, to: data.to, ...data.filters };
    if (kind === 'daily') return { title: 'Daily Operations Report', filters, rows: data.rows, totals: { ...data.totals, date: 'TOTAL' }, columns: [
      { key: 'date', header: 'Date', width: 12 }, { key: 'activeCoordinators', header: 'Active Coordinators', format: 'number' }, { key: 'scheduledCoordinators', header: 'Scheduled', format: 'number' },
      { key: 'loginCompliance', header: 'Login Compliance %', format: 'pct' }, { key: 'plannedVisits', header: 'Planned Visits', format: 'number' }, { key: 'completedVisits', header: 'Completed Visits', format: 'number' },
      { key: 'missedVisits', header: 'Missed Visits', format: 'number' }, { key: 'visitCompletionRate', header: 'Completion %', format: 'pct' }, { key: 'stockRecords', header: 'Stock Records', format: 'number' },
      { key: 'oosRecords', header: 'OOS Records', format: 'number' }, { key: 'geoViolations', header: 'Geo Violations', format: 'number' }, { key: 'suspiciousActivities', header: 'Suspicious', format: 'number' },
      { key: 'quarantinedSyncEvents', header: 'Quarantined Sync', format: 'number' }] };
    if (kind === 'coordinators') return { title: 'Coordinator Performance Report', filters, rows: data.rows, columns: [
      { key: 'employeeId', header: 'Employee ID', width: 11 }, { key: 'nameAr', header: 'الاسم', width: 18 }, { key: 'nameEn', header: 'Name', width: 18 }, { key: 'areaNameEn', header: 'Area', width: 14 },
      { key: 'scheduledWorkingDays', header: 'Sched. Days', format: 'number' }, { key: 'daysWorked', header: 'Days Worked', format: 'number' }, { key: 'loginCompliance', header: 'Login Compl. %', format: 'pct' },
      { key: 'assignedVisits', header: 'Assigned Visits', format: 'number' }, { key: 'completedVisits', header: 'Completed', format: 'number' }, { key: 'missedVisits', header: 'Missed', format: 'number' },
      { key: 'avgVisitDurationMin', header: 'Avg Visit (min)', format: 'number' }, { key: 'stockTransactions', header: 'Stock Tx', format: 'number' }, { key: 'oosTransactions', header: 'OOS Tx', format: 'number' },
      { key: 'locationCompliance', header: 'Location Compl. %', format: 'pct' }, { key: 'dataQualityFlags', header: 'Data Quality Flags', format: 'number' }] };
    if (kind === 'branches') return { title: 'Branch Performance Report', filters, rows: data.rows, totals: { ...data.totals, branchCode: 'TOTAL' }, columns: [
      { key: 'branchCode', header: 'Code', width: 10 }, { key: 'branchNameAr', header: 'الفرع', width: 20 }, { key: 'branchNameEn', header: 'Branch', width: 20 }, { key: 'areaNameEn', header: 'Area', width: 14 },
      { key: 'lastVisitAt', header: 'Last Visit', format: 'datetime', width: 15 }, { key: 'totalChecks', header: 'Total SKU Checks', format: 'number' }, { key: 'availableChecks', header: 'Available', format: 'number' },
      { key: 'oosChecks', header: 'OOS', format: 'number' }, { key: 'zeroStockChecks', header: 'Zero Stock', format: 'number' }, { key: 'notForSaleChecks', header: 'Not For Sale', format: 'number' },
      { key: 'notListedChecks', header: 'Not Listed', format: 'number' }, { key: 'availabilityRate', header: 'Availability %', format: 'pct' }, { key: 'oosRate', header: 'OOS %', format: 'pct' }] };
    if (kind === 'products') return { title: 'Product Availability Report', filters, rows: data.rows.map((r: any) => ({ ...r, distributionText: (r.distribution as any[]).slice(0, 5).map((x) => `${x.branch}: ${x.oos}/${x.checks}`).join(' | ') })), totals: { ...data.totals, skuCode: 'TOTAL' }, columns: [
      { key: 'skuCode', header: 'SKU', width: 14 }, { key: 'productNameAr', header: 'المنتج', width: 20 }, { key: 'productNameEn', header: 'Product', width: 20 }, { key: 'categoryNameEn', header: 'Category', width: 12 },
      { key: 'totalChecks', header: 'Total Checks', format: 'number' }, { key: 'availableChecks', header: 'Available', format: 'number' }, { key: 'oosChecks', header: 'OOS', format: 'number' },
      { key: 'notListedChecks', header: 'Not Listed', format: 'number' }, { key: 'availabilityRate', header: 'Availability %', format: 'pct' }, { key: 'oosRate', header: 'OOS %', format: 'pct' },
      { key: 'branchesChecked', header: 'Branches', format: 'number' }, { key: 'distributionText', header: 'Branch Distribution (OOS/checks)', width: 40 }] };
    throw new AppException('NOT_FOUND');
  }
}
