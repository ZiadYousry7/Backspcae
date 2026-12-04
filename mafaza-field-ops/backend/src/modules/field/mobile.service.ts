import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuthUser } from '../../common/auth/decorators';
import { SettingsService } from '../../common/settings/settings.service';
import { addDays, localDate, startOfLocalDayUtc, endOfLocalDayUtc, localParts } from '../../common/time';
import { pickSchedule } from '../../common/risk/schedule-eligibility';
import { OosReason, OosType, WorkSchedule } from '../../database/entities';
import { AuthService } from '../auth/auth.service';
import { FieldValidationService } from '../field-core/field-validation.service';
import { SessionsService } from './sessions.service';

/** Everything the coordinator app caches for offline use. */
@Injectable()
export class MobileService {
  constructor(private ds: DataSource, private auth: AuthService, private sessions: SessionsService, private field: FieldValidationService, private settings: SettingsService) {}

  async bootstrap(user: AuthUser) {
    const today = localDate();
    const areaIds = await this.field.assignedAreaIds(user.id);
    const schedules = await this.ds.getRepository(WorkSchedule).find({ where: { coordinatorId: user.id } });
    const sched = pickSchedule(schedules.map((s) => ({ ...s, effectiveStart: String(s.effectiveStart).slice(0, 10), effectiveEnd: s.effectiveEnd ? String(s.effectiveEnd).slice(0, 10) : null })), today);
    const weekday = localParts(new Date()).weekday;
    const exceptions = await this.ds.query(`SELECT type, start_time AS "startTime", end_time AS "endTime", reason FROM schedule_exceptions WHERE date = $1 AND (coordinator_id = $2 OR coordinator_id IS NULL)`, [today, user.id]);
    const visits = await this.ds.query(
      `SELECT sv.id, sv.branch_id AS "branchId", sv.scheduled_date AS "scheduledDate", sv.scheduled_start_time AS "startTime", sv.scheduled_end_time AS "endTime",
              sv.visit_order AS "visitOrder", sv.expected_duration_min AS "expectedDurationMin", sv.status, sv.source,
              v.id AS "visitId", v.client_event_id AS "visitClientId", v.started_at AS "startedAt", v.completed_at AS "completedAt", v.status AS "visitStatus"
         FROM scheduled_visits sv LEFT JOIN visits v ON v.scheduled_visit_id = sv.id
        WHERE sv.coordinator_id = $1 AND sv.scheduled_date BETWEEN $2 AND $3 AND sv.status NOT IN ('CANCELLED','RESCHEDULED') ORDER BY sv.scheduled_date, sv.visit_order`, [user.id, today, addDays(today, 1)]);
    const branches = areaIds.length ? await this.ds.query(
      `SELECT b.id, b.code, b.name_ar AS "nameAr", b.name_en AS "nameEn", b.address, b.chain, ST_Y(b.location) AS lat, ST_X(b.location) AS lng, b.geofence_radius_m AS "geofenceRadiusM",
              b.visit_requirements AS "visitRequirements", COALESCE((SELECT array_agg(sku_id) FROM branch_assortments ba WHERE ba.branch_id = b.id), '{}') AS "assortmentSkuIds"
         FROM branches b WHERE b.area_id = ANY($1::uuid[]) AND b.status = 'ACTIVE' AND b.deleted_at IS NULL ORDER BY b.code`, [areaIds]) : [];
    const skus = await this.ds.query(
      `SELECT s.id, s.sku_code AS "skuCode", s.barcode, s.unit_code AS "unitCode", u.allows_decimal AS "allowsDecimal", s.pack_size AS "packSize",
              p.id AS "productId", p.name_ar AS "nameAr", p.name_en AS "nameEn", p.brand, p.image_url AS "imageUrl", c.name_ar AS "categoryNameAr", c.name_en AS "categoryNameEn"
         FROM skus s JOIN products p ON p.id = s.product_id JOIN product_categories c ON c.id = p.category_id JOIN units u ON u.code = s.unit_code
        WHERE s.status = 'ACTIVE' AND p.status = 'ACTIVE' AND s.deleted_at IS NULL AND p.deleted_at IS NULL ORDER BY c.code, p.name_ar, s.sku_code`);
    return {
      serverTime: new Date().toISOString(), timezone: 'Africa/Cairo', localDate: today,
      profile: await this.auth.profile(user.id),
      session: await this.sessions.current(user),
      schedule: { id: sched?.id ?? null, name: sched?.name ?? null, today: sched ? sched.days.filter((d) => d.day === weekday) : [], days: sched?.days ?? [], exceptions, eligibility: await this.field.scheduleEligibility(user.id) },
      visits, branches, skus,
      units: await this.ds.query(`SELECT code, name_ar AS "nameAr", name_en AS "nameEn", allows_decimal AS "allowsDecimal" FROM units WHERE active`),
      oosReasons: Object.values(OosReason), oosTypes: Object.values(OosType),
      config: { ...(await this.sessions.trackingConfig()), offlineValidityHours: await this.settings.get<number>('session.offline_validity_hours') },
    };
  }

  async history(user: AuthUser, days = 7) {
    const from = startOfLocalDayUtc(addDays(localDate(), -Math.min(30, Math.max(1, days)) + 1));
    const stock = await this.ds.query(
      `SELECT t.id, 'STOCK' AS type, t.client_event_id AS "clientEventId", t.status, t.event_at AS "eventAt", t.received_at AS "receivedAt", t.quantity::float AS quantity, t.unit_code AS "unitCode",
              s.sku_code AS "skuCode", p.name_ar AS "productNameAr", p.name_en AS "productNameEn", b.name_ar AS "branchNameAr", b.name_en AS "branchNameEn", t.offline, t.flagged
         FROM stock_transactions t JOIN skus s ON s.id = t.sku_id JOIN products p ON p.id = s.product_id JOIN branches b ON b.id = t.branch_id
        WHERE t.coordinator_id = $1 AND t.event_at >= $2`, [user.id, from]);
    const oos = await this.ds.query(
      `SELECT o.id, 'OOS' AS type, o.client_event_id AS "clientEventId", o.status, o.event_at AS "eventAt", o.received_at AS "receivedAt", o.reason, o.oos_type AS "oosType",
              s.sku_code AS "skuCode", p.name_ar AS "productNameAr", p.name_en AS "productNameEn", b.name_ar AS "branchNameAr", b.name_en AS "branchNameEn", o.offline, o.flagged
         FROM oos_records o JOIN skus s ON s.id = o.sku_id JOIN products p ON p.id = s.product_id JOIN branches b ON b.id = o.branch_id
        WHERE o.coordinator_id = $1 AND o.event_at >= $2`, [user.id, from]);
    const rejected = await this.ds.query(
      `SELECT id, event_type AS type, client_event_id AS "clientEventId", status, event_at AS "eventAt", received_at AS "receivedAt", result_code AS code, result_message AS message
         FROM synchronization_events WHERE user_id = $1 AND status = 'REJECTED' AND event_at >= $2`, [user.id, from]);
    return [...stock, ...oos, ...rejected].sort((a, b) => (a.eventAt < b.eventAt ? 1 : -1));
  }

  async summary(user: AuthUser) {
    const today = localDate();
    const from = startOfLocalDayUtc(today), to = endOfLocalDayUtc(today);
    const [r] = await this.ds.query(
      `SELECT (SELECT count(*)::int FROM scheduled_visits WHERE coordinator_id = $1 AND scheduled_date = $2 AND status NOT IN ('CANCELLED','RESCHEDULED')) AS "plannedVisits",
              (SELECT count(*)::int FROM scheduled_visits WHERE coordinator_id = $1 AND scheduled_date = $2 AND status = 'COMPLETED') AS "completedVisits",
              (SELECT count(*)::int FROM stock_transactions WHERE coordinator_id = $1 AND event_at BETWEEN $3 AND $4) AS "stockRecords",
              (SELECT count(*)::int FROM oos_records WHERE coordinator_id = $1 AND event_at BETWEEN $3 AND $4) AS "oosRecords",
              (SELECT count(*)::int FROM synchronization_events WHERE user_id = $1 AND status = 'REQUIRES_REVIEW' AND received_at BETWEEN $3 AND $4) AS "underReview",
              (SELECT count(*)::int FROM synchronization_events WHERE user_id = $1 AND status = 'REJECTED' AND received_at BETWEEN $3 AND $4) AS "rejected"`,
      [user.id, today, from, to]);
    return { date: today, ...r };
  }
}
