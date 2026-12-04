import { Inject, Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { DataSource, EntityManager } from 'typeorm';
import { APP_CONFIG, AppConfig } from '../../config/configuration';
import { AuthUser } from '../../common/auth/decorators';
import { computeEventHash, decryptSecret, hmacHex, safeEqualHex } from '../../common/crypto';
import { AppException } from '../../common/errors';
import { OfflineSessionAuthorization, SyncEventStatus, SynchronizationEvent, WorkSession } from '../../database/entities';
import { FieldOpsService } from './field-ops.service';
import { FieldCtx, FieldOutcome } from './field.types';

export interface SyncEventInput {
  clientEventId: string;
  seq: number;
  type: 'VISIT_START' | 'VISIT_COMPLETE' | 'STOCK' | 'OOS' | 'BRANCH_CLOSED';
  eventAt: string;
  prevHash: string;
  hash: string;
  signature: string;
  payload: Record<string, any>;
}

export interface SyncResult {
  clientEventId: string;
  seq: number;
  status: SyncEventStatus | 'RETRY' | 'NOT_PROCESSED';
  code?: string;
  message?: string;
  entityType?: string;
  entityId?: string;
  originalStatus?: string;
}

class Rollback extends Error { constructor(public outcome: FieldOutcome) { super('rollback'); } }

/** Events submitted this long after capture are treated as offline (queued) events. */
const OFFLINE_THRESHOLD_MS = 120_000;
const SKEW_MS = 120_000;

/**
 * Offline-first synchronization engine.
 * For each event, in sequence order: idempotency check -> hash chain + HMAC verification -> authorization window ->
 * same business validation as online (FieldOpsService) -> commit / quarantine / reject -> evidence stored in
 * synchronization_events. Nothing is silently discarded; transient problems return RETRY and stop the batch so
 * chain order is preserved.
 */
@Injectable()
export class SyncService {
  private readonly logger = new Logger('Sync');
  constructor(private ds: DataSource, private ops: FieldOpsService, @Inject(APP_CONFIG) private cfg: AppConfig) {}

  async process(user: AuthUser, authorizationId: string, events: SyncEventInput[], telemetry: { pendingCount?: number }) {
    if (user.client !== 'MOBILE' || !user.deviceId) throw new AppException('CLIENT_NOT_ALLOWED');
    const auth = await this.ds.getRepository(OfflineSessionAuthorization).findOne({ where: { id: authorizationId } });
    if (!auth || auth.userId !== user.id) throw new AppException('NOT_FOUND', { entity: 'offline authorization' });
    if (auth.deviceId !== user.deviceId) throw new AppException('DEVICE_NOT_AUTHORIZED');
    const key = decryptSecret(auth.signingKeyCiphertext, this.cfg.dataEncryptionKey);
    const batchId = randomUUID();
    const results: SyncResult[] = [];
    const sorted = [...events].sort((a, b) => a.seq - b.seq);
    let stop = false;
    for (const ev of sorted) {
      if (stop) { results.push({ clientEventId: ev.clientEventId, seq: ev.seq, status: 'NOT_PROCESSED' }); continue; }
      const r = await this.processOne(user, auth.id, key, ev, batchId);
      results.push(r);
      if (r.status === 'RETRY') stop = true;
    }
    await this.ds.query(`UPDATE work_sessions SET last_sync_at = now(), pending_sync_count = $2 WHERE id = $1`, [auth.sessionId, Math.max(0, telemetry.pendingCount ?? 0)]);
    const fresh = await this.ds.getRepository(OfflineSessionAuthorization).findOneByOrFail({ id: auth.id });
    return { batchId, results, chain: { lastSeq: fresh.lastSeq, lastHash: fresh.lastHash }, serverTime: new Date().toISOString() };
  }

  private async processOne(user: AuthUser, authId: string, key: Buffer, ev: SyncEventInput, batchId: string): Promise<SyncResult> {
    const base = { clientEventId: ev.clientEventId, seq: ev.seq };
    if (!ev.clientEventId || !/^[A-Za-z0-9-]{8,64}$/.test(ev.clientEventId)) return { ...base, status: SyncEventStatus.REJECTED, code: 'VALIDATION_FAILED', message: 'invalid clientEventId' };
    const prior = await this.ds.getRepository(SynchronizationEvent).findOne({ where: { clientEventId: ev.clientEventId } });
    if (prior) {
      if (prior.userId !== user.id) return { ...base, status: SyncEventStatus.REJECTED, code: 'CONFLICT' };
      return { ...base, status: SyncEventStatus.DUPLICATE, originalStatus: prior.status, code: prior.resultCode ?? undefined, entityType: prior.entityType ?? undefined, entityId: prior.entityId ?? undefined };
    }
    const receivedAt = new Date();
    const eventAt = new Date(ev.eventAt);
    if (Number.isNaN(eventAt.getTime()) || !ev.payload || typeof ev.payload !== 'object') return { ...base, status: SyncEventStatus.REJECTED, code: 'VALIDATION_FAILED', message: 'invalid event' };

    try {
      return await this.ds.transaction(async (em) => {
        const auth = await em.getRepository(OfflineSessionAuthorization).findOne({ where: { id: authId }, lock: { mode: 'pessimistic_write' } });
        const issues = this.verify(ev, key, auth!, eventAt);
        const loc = ev.payload.location ?? {};
        const ctx: FieldCtx = {
          userId: user.id, username: user.username, deviceId: user.deviceId!, sessionId: auth!.sessionId, clientEventId: ev.clientEventId,
          eventAt, receivedAt, offline: receivedAt.getTime() - eventAt.getTime() > OFFLINE_THRESHOLD_MS || issues.length > 0,
          location: { lat: Number(loc.lat), lng: Number(loc.lng), accuracyM: loc.accuracyM ?? null, isMocked: !!loc.isMocked },
          signals: ev.payload.signals, chainSeq: ev.seq, eventHash: ev.hash, integrityIssues: issues, em,
        };
        if (!Number.isFinite(ctx.location.lat) || !Number.isFinite(ctx.location.lng)) throw new Rollback({ status: 'REJECTED', code: 'LOCATION_REQUIRED' });
        const outcome = await this.ops.run(ctx, () => this.dispatch(ctx, ev));
        if (outcome.status === 'REJECTED' && outcome.code === 'PHOTO_REQUIRED' && (outcome.data?.details as any)?.reason === 'photo not uploaded') {
          throw new Rollback({ status: 'REJECTED', code: 'ATTACHMENT_PENDING' });
        }
        if (outcome.status === 'REJECTED') throw new Rollback(outcome);
        await this.store(em, user, auth!, ev, eventAt, receivedAt, batchId, outcome, issues);
        await this.ops.auditOutcome(ctx, `SYNC_${ev.type}`, outcome);
        return { ...base, status: outcome.status === 'DUPLICATE' ? SyncEventStatus.DUPLICATE : (outcome.status as SyncEventStatus), code: outcome.code, entityType: outcome.entityType, entityId: outcome.entityId };
      });
    } catch (e) {
      if (e instanceof Rollback) {
        if (e.outcome.code === 'ATTACHMENT_PENDING') return { ...base, status: 'RETRY', code: 'ATTACHMENT_PENDING', message: 'Upload the OOS photo first' };
        // Business rejection: evidence is still recorded and the chain advances.
        await this.ds.transaction(async (em) => {
          const auth = await em.getRepository(OfflineSessionAuthorization).findOne({ where: { id: authId }, lock: { mode: 'pessimistic_write' } });
          await this.store(em, user, auth!, ev, eventAt, receivedAt, batchId, e.outcome, this.verify(ev, key, auth!, eventAt));
        });
        return { ...base, status: SyncEventStatus.REJECTED, code: e.outcome.code, message: e.outcome.message };
      }
      this.logger.error(`sync event ${ev.clientEventId} failed: ${(e as Error).message}`);
      return { ...base, status: 'RETRY', code: 'SERVER_ERROR' };
    }
  }

  /** Tamper-evidence checks. They detect modification; they do not prove when / where an event happened. */
  verify(ev: SyncEventInput, key: Buffer, auth: OfflineSessionAuthorization, eventAt: Date): string[] {
    const issues: string[] = [];
    const expected = computeEventHash({ prevHash: ev.prevHash, seq: ev.seq, clientEventId: ev.clientEventId, type: ev.type, eventAt: ev.eventAt, payload: ev.payload });
    if (!safeEqualHex(expected, (ev.hash ?? '').toLowerCase())) issues.push('HASH_MISMATCH');
    else if (!safeEqualHex(hmacHex(key, ev.hash), (ev.signature ?? '').toLowerCase())) issues.push('SIGNATURE_INVALID');
    if (ev.seq !== auth.lastSeq + 1) issues.push(ev.seq <= auth.lastSeq ? 'CHAIN_REPLAY_OR_FORK' : 'CHAIN_GAP');
    else if (ev.prevHash !== auth.lastHash) issues.push('CHAIN_BROKEN');
    const end = auth.revokedAt && auth.revokedAt < auth.expiresAt ? auth.revokedAt : auth.expiresAt;
    if (eventAt.getTime() < auth.issuedAt.getTime() - SKEW_MS || eventAt.getTime() > end.getTime() + SKEW_MS) issues.push('OUTSIDE_OFFLINE_AUTHORIZATION');
    return issues;
  }

  private dispatch(ctx: FieldCtx, ev: SyncEventInput): Promise<FieldOutcome> {
    const p = ev.payload;
    switch (ev.type) {
      case 'VISIT_START': return this.ops.startVisit(ctx, { scheduledVisitId: p.scheduledVisitId });
      case 'VISIT_COMPLETE': return this.ops.completeVisit(ctx, { visitId: p.visitId, visitClientId: p.visitClientId, notes: p.notes });
      case 'STOCK': return this.ops.recordStock(ctx, { visitId: p.visitId, visitClientId: p.visitClientId, skuId: p.skuId, quantity: p.quantity, unitCode: p.unitCode });
      case 'OOS': return this.ops.recordOos(ctx, { visitId: p.visitId, visitClientId: p.visitClientId, skuId: p.skuId, reason: p.reason, oosType: p.oosType, clientAttachmentId: p.clientAttachmentId, attachmentId: p.attachmentId, notes: p.notes });
      case 'BRANCH_CLOSED': return this.ops.reportBranchClosed(ctx, { scheduledVisitId: p.scheduledVisitId, reason: p.reason, clientAttachmentId: p.clientAttachmentId });
      default: return Promise.resolve({ status: 'REJECTED', code: 'VALIDATION_FAILED', message: `unknown event type ${ev.type}` });
    }
  }

  private async store(em: EntityManager, user: AuthUser, auth: OfflineSessionAuthorization, ev: SyncEventInput, eventAt: Date, receivedAt: Date, batchId: string, o: FieldOutcome, issues: string[]) {
    const status = o.status === 'DUPLICATE' ? SyncEventStatus.DUPLICATE : (o.status as SyncEventStatus);
    await em.getRepository(SynchronizationEvent).insert({
      clientEventId: ev.clientEventId, userId: user.id, deviceId: user.deviceId, sessionId: auth.sessionId, eventType: String(ev.type).slice(0, 20), seq: ev.seq,
      prevHash: String(ev.prevHash ?? '').slice(0, 64), eventHash: String(ev.hash ?? '').slice(0, 64), signature: String(ev.signature ?? '').slice(0, 64) || null,
      payload: ev.payload, eventAt, receivedAt, status, resultCode: o.code ? String(o.code) : null, resultMessage: o.message ?? null,
      entityType: o.entityType ?? null, entityId: o.entityId ?? null, batchId, integrityOk: issues.length === 0, integrityIssues: (issues.length ? issues : null) as any,
    });
    // Advance the chain only when this link itself is authentic.
    if (ev.seq > auth.lastSeq && !issues.includes('HASH_MISMATCH') && !issues.includes('SIGNATURE_INVALID')) {
      await em.getRepository(OfflineSessionAuthorization).update(auth.id, { lastSeq: ev.seq, lastHash: ev.hash });
    }
    void WorkSession;
  }

  async status(user: AuthUser, ids: string[]) {
    if (!ids.length) return [];
    return this.ds.query(`SELECT client_event_id AS "clientEventId", status, result_code AS code, entity_type AS "entityType", entity_id AS "entityId", received_at AS "receivedAt"
      FROM synchronization_events WHERE user_id = $1 AND client_event_id = ANY($2)`, [user.id, ids.slice(0, 500)]);
  }
}
