import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { RiskLevel, ScheduleException, SecurityEvent, WorkSchedule } from '../../database/entities';
import { assessRisk, DeviceSignals, Fix, RiskResult } from '../../common/risk/risk-engine';
import { checkEligibility, EligibilityResult, pickSchedule } from '../../common/risk/schedule-eligibility';
import { SettingsService } from '../../common/settings/settings.service';
import { localDate } from '../../common/time';
import { point } from '../../common/geo';
import { AlertsService } from '../../common/alerts/alerts.service';

export interface AreaCheck { inside: boolean; areaId: string | null; assignedAreaIds: string[]; distanceToAreaM: number | null }

/** Server-side geographic, schedule and risk validation shared by login, sessions, visits, stock, OOS and sync. */
@Injectable()
export class FieldValidationService {
  constructor(private ds: DataSource, private settings: SettingsService, private alerts: AlertsService) {}

  async assignedAreaIds(userId: string, at: Date = new Date(), em?: EntityManager): Promise<string[]> {
    const rows: { area_id: string }[] = await (em ?? this.ds).query(
      `SELECT aa.area_id FROM area_assignments aa JOIN areas a ON a.id = aa.area_id
        WHERE aa.user_id = $1 AND aa.assignment_role = 'COORDINATOR' AND a.status = 'ACTIVE' AND a.deleted_at IS NULL
          AND aa.effective_from <= $2 AND (aa.effective_to IS NULL OR aa.effective_to > $2)`, [userId, at]);
    return rows.map((r) => r.area_id);
  }

  /** PostGIS containment check against the coordinator's assigned area boundaries. */
  async checkArea(userId: string, lat: number, lng: number, at: Date = new Date(), em?: EntityManager): Promise<AreaCheck> {
    const ids = await this.assignedAreaIds(userId, at, em);
    if (!ids.length) return { inside: false, areaId: null, assignedAreaIds: [], distanceToAreaM: null };
    const rows: { id: string; inside: boolean; dist: number }[] = await (em ?? this.ds).query(
      `SELECT id, ST_Covers(boundary, ST_SetSRID(ST_MakePoint($2, $3), 4326)) AS inside,
              ST_Distance(boundary::geography, ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography) AS dist
         FROM areas WHERE id = ANY($1::uuid[]) ORDER BY inside DESC, dist ASC`, [ids, lng, lat]);
    const best = rows[0];
    return { inside: !!best?.inside, areaId: best?.inside ? best.id : null, assignedAreaIds: ids, distanceToAreaM: best ? Math.round(best.dist) : null };
  }

  async branchDistanceM(branchId: string, lat: number, lng: number, em?: EntityManager): Promise<number> {
    const [r] = await (em ?? this.ds).query(
      `SELECT ST_Distance(location::geography, ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography) AS d FROM branches WHERE id = $1`, [branchId, lng, lat]);
    return r ? Number(r.d) : Number.POSITIVE_INFINITY;
  }

  /** Allowed distance from branch = geofence radius + min(GPS accuracy, configured allowance). */
  async branchAllowanceM(radiusM: number, accuracyM: number | null | undefined) {
    const maxAllow = await this.settings.get<number>('geo.branch_accuracy_allowance_max_m');
    return radiusM + Math.min(accuracyM ?? 0, maxAllow);
  }

  async scheduleEligibility(userId: string, at: Date = new Date(), em?: EntityManager): Promise<EligibilityResult> {
    const date = localDate(at);
    const m = em ?? this.ds.manager;
    const schedules = await m.getRepository(WorkSchedule).find({ where: { coordinatorId: userId } });
    const schedule = pickSchedule(schedules, date);
    const exceptions = await m.getRepository(ScheduleException).createQueryBuilder('e')
      .where('e.date = :date', { date }).andWhere('(e.coordinator_id = :u OR e.coordinator_id IS NULL)', { u: userId }).getMany();
    const before = await this.settings.get<number>('schedule.grace_before_min');
    const after = await this.settings.get<number>('schedule.grace_after_min');
    return checkEligibility(schedule, exceptions, at, before, after);
  }

  async assessFix(userId: string, fix: Fix, signals: DeviceSignals | undefined, opts: { offline?: boolean; serverNow?: Date } = {}, em?: EntityManager): Promise<RiskResult> {
    const prev: { lat: number; lng: number; accuracy_m: number | null; recorded_at: Date }[] = await (em ?? this.ds).query(
      `SELECT ST_Y(location) AS lat, ST_X(location) AS lng, accuracy_m, recorded_at FROM location_logs
        WHERE user_id = $1 AND recorded_at <= $2 ORDER BY recorded_at DESC LIMIT 12`, [userId, fix.at]);
    let identical = 0;
    for (const p of prev) {
      if (Math.abs(p.lat - fix.lat) < 1e-7 && Math.abs(p.lng - fix.lng) < 1e-7) identical++;
      else break;
    }
    const s = await this.settings.all();
    return assessRisk({
      fix, signals, offline: opts.offline, identicalPrevious: identical, serverNow: opts.serverNow ?? new Date(),
      previous: prev[0] ? { lat: prev[0].lat, lng: prev[0].lng, accuracyM: prev[0].accuracy_m, at: new Date(prev[0].recorded_at) } : null,
      settings: {
        maxAccuracyM: s.get('geo.max_accuracy_m') as number, maxSpeedKmh: s.get('risk.max_speed_kmh') as number,
        identicalThreshold: s.get('risk.identical_coords_threshold') as number,
        skewWarningS: s.get('risk.clock_skew_warning_s') as number, skewSuspiciousS: s.get('risk.clock_skew_suspicious_s') as number,
      },
    });
  }

  /** Persists every non-normal security decision with its reasons; raises alerts for suspicious ones. */
  async recordSecurityEvent(e: {
    userId: string | null; deviceId?: string | null; sessionId?: string | null; eventType: string; risk: RiskResult | { level: RiskLevel; reasons: any[] };
    decision: string; lat?: number; lng?: number; entityType?: string; entityId?: string;
  }, em?: EntityManager) {
    await (em ?? this.ds.manager).getRepository(SecurityEvent).insert({
      userId: e.userId, deviceId: e.deviceId ?? null, sessionId: e.sessionId ?? null, eventType: e.eventType, level: e.risk.level,
      reasons: e.risk.reasons as any, decision: e.decision, location: e.lat !== undefined && e.lng !== undefined ? point(e.lat, e.lng) : null,
      entityType: e.entityType ?? null, entityId: e.entityId ?? null,
    });
    if (e.risk.level === RiskLevel.SUSPICIOUS || e.risk.level === RiskLevel.RESTRICTED) {
      void this.alerts.raise({
        type: 'SUSPICIOUS_GPS', subjectUserId: e.userId, entityType: e.entityType, entityId: e.entityId ?? null,
        titleAr: 'نشاط موقع مشبوه', titleEn: 'Suspicious location activity',
        message: `${e.eventType}: ${(e.risk.reasons as { code: string }[]).map((r) => r.code).join(', ')} -> ${e.decision}`,
        dedupeKey: `SUSPICIOUS_GPS:${e.userId}:${e.eventType}`,
      });
    }
  }
}
