import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Alert, AlertSeverity, Notification } from '../../database/entities';
import { SettingsService } from '../settings/settings.service';
import { PushService } from './push.service';

export interface RaiseAlert {
  type: string;
  titleAr: string;
  titleEn: string;
  message?: string;
  subjectUserId?: string | null;
  areaId?: string | null;
  entityType?: string;
  entityId?: string | null;
  dedupeKey?: string;
  data?: Record<string, unknown>;
  /** Also notify these users directly (e.g. the coordinator). */
  extraRecipients?: string[];
}

interface Rule { enabled: boolean; severity: AlertSeverity; roles: string[]; minCount?: number }

/** Central alert + notification dispatcher with configurable rules, recipients and de-duplication. */
@Injectable()
export class AlertsService {
  private readonly logger = new Logger('Alerts');
  constructor(private ds: DataSource, private settings: SettingsService, private push: PushService) {}

  async raise(a: RaiseAlert): Promise<Alert | null> {
    try {
      const rules = (await this.settings.get<Record<string, Rule>>('alerts.rules')) ?? {};
      const rule = rules[a.type];
      if (rule && !rule.enabled) return null;
      const severity = rule?.severity ?? AlertSeverity.INFO;
      const dedupeMin = await this.settings.get<number>('alerts.dedupe_minutes');
      const dedupeKey = a.dedupeKey ?? `${a.type}:${a.subjectUserId ?? ''}:${a.entityId ?? ''}`;
      const dup = await this.ds.query(`SELECT 1 FROM alerts WHERE dedupe_key = $1 AND created_at > now() - ($2 || ' minutes')::interval LIMIT 1`, [dedupeKey, String(dedupeMin)]);
      if (dup.length) return null;
      const alert = await this.ds.getRepository(Alert).save({
        type: a.type, severity, titleAr: a.titleAr, titleEn: a.titleEn, message: a.message ?? null,
        subjectUserId: a.subjectUserId ?? null, areaId: a.areaId ?? null, entityType: a.entityType ?? null, entityId: a.entityId ?? null, dedupeKey,
      });
      const recipients = new Set<string>(a.extraRecipients ?? []);
      for (const id of await this.recipients(rule?.roles ?? ['ADMIN'], a.subjectUserId ?? null)) recipients.add(id);
      if (recipients.size) {
        const notes = [...recipients].map((rid) => ({
          recipientId: rid, alertId: alert.id, type: a.type, severity, titleAr: a.titleAr, titleEn: a.titleEn,
          body: a.message ?? null, data: { ...(a.data ?? {}), entityType: a.entityType, entityId: a.entityId, subjectUserId: a.subjectUserId },
        }));
        const saved = await this.ds.getRepository(Notification).save(notes);
        void this.push.enqueue(saved.map((n) => n.id));
      }
      return alert;
    } catch (e) {
      this.logger.error(`Failed to raise alert ${a.type}: ${(e as Error).message}`);
      return null;
    }
  }

  /** Role-based recipients; supervisors only receive alerts about their own team. */
  private async recipients(roles: string[], subjectUserId: string | null): Promise<string[]> {
    const rows: { id: string; code: string }[] = await this.ds.query(
      `SELECT u.id, r.code FROM users u JOIN user_roles ur ON ur.user_id = u.id JOIN roles r ON r.id = ur.role_id
        WHERE r.code = ANY($1) AND u.status = 'ACTIVE' AND u.deleted_at IS NULL`, [roles]);
    if (!subjectUserId) return rows.map((r) => r.id);
    const sup: { sid: string }[] = await this.ds.query(
      `SELECT supervisor_id AS sid FROM users WHERE id = $1 AND supervisor_id IS NOT NULL
       UNION SELECT s.user_id FROM area_assignments s JOIN area_assignments c ON c.area_id = s.area_id
        WHERE c.user_id = $1 AND c.effective_to IS NULL AND s.effective_to IS NULL AND s.assignment_role = 'SUPERVISOR'`, [subjectUserId]);
    const team = new Set(sup.map((s) => s.sid));
    return rows.filter((r) => r.code !== 'SUPERVISOR' || team.has(r.id)).map((r) => r.id);
  }
}
