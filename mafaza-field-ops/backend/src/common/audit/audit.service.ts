import { Injectable, Logger } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { AuditLog } from '../../database/entities';

export interface AuditInput {
  actor?: { id: string; username: string } | null;
  action: string;
  entityType?: string;
  entityId?: string | null;
  previousState?: unknown;
  newState?: unknown;
  deviceId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  result?: 'SUCCESS' | 'FAILURE' | 'DENIED';
  reason?: string | null;
}

const SENSITIVE = /password|hash|secret|token|key/i;
function scrub(v: unknown): unknown {
  if (v === null || v === undefined || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(scrub);
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, SENSITIVE.test(k) ? '[REDACTED]' : scrub(x)]));
}

/** Append-only audit trail (DB triggers forbid UPDATE / DELETE). */
@Injectable()
export class AuditService {
  private readonly logger = new Logger('Audit');
  private throttle = new Map<string, number>();
  constructor(private ds: DataSource) {}

  async log(i: AuditInput, em?: EntityManager): Promise<void> {
    const repo = (em ?? this.ds.manager).getRepository(AuditLog);
    try {
      await repo.insert({
        actorId: i.actor?.id ?? null, actorUsername: i.actor?.username ?? null, action: i.action,
        entityType: i.entityType ?? null, entityId: i.entityId ?? null,
        previousState: (scrub(i.previousState) ?? null) as any, newState: (scrub(i.newState) ?? null) as any,
        deviceId: i.deviceId ?? null, ip: i.ip ?? null, userAgent: i.userAgent ?? null,
        result: i.result ?? 'SUCCESS', reason: i.reason ?? null,
      });
    } catch (e) {
      // Audit failure inside a transaction must abort the business operation.
      if (em) throw e;
      this.logger.error(`Audit write failed: ${(e as Error).message}`);
    }
  }

  /** Audit at most once per window for high-frequency reads (e.g. live map polling). */
  async logThrottled(key: string, windowMs: number, i: AuditInput) {
    const last = this.throttle.get(key) ?? 0;
    if (Date.now() - last < windowMs) return;
    this.throttle.set(key, Date.now());
    await this.log(i);
  }
}
