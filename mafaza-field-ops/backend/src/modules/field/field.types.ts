import { EntityManager } from 'typeorm';
import { DeviceSignals } from '../../common/risk/risk-engine';
import { ErrorCode } from '../../common/errors';

export interface FieldLocation { lat: number; lng: number; accuracyM?: number | null; isMocked?: boolean }

/** Execution context of one field event (online REST call or one synchronized offline event). */
export interface FieldCtx {
  userId: string;
  username: string;
  deviceId: string;
  sessionId: string;
  clientEventId: string;
  eventAt: Date;
  receivedAt: Date;
  offline: boolean;
  location: FieldLocation;
  signals?: DeviceSignals;
  chainSeq?: number | null;
  eventHash?: string | null;
  /** Integrity problems found by the sync engine (hash chain / signature / auth window). */
  integrityIssues?: string[];
  /** Set by a reviewer accepting a quarantined event: soft checks become warnings. */
  reviewOverride?: { reviewerId: string; note: string };
  em: EntityManager;
}

export type OutcomeStatus = 'ACCEPTED' | 'REJECTED' | 'REQUIRES_REVIEW' | 'DUPLICATE';

export interface FieldOutcome {
  status: OutcomeStatus;
  code?: ErrorCode | string;
  message?: string;
  entityType?: 'visit' | 'stock' | 'oos' | 'visit_exception';
  entityId?: string;
  data?: Record<string, unknown>;
}

/** A hard business rule failure: the event is definitively invalid (REJECTED). */
export class HardFailure extends Error {
  constructor(public code: ErrorCode, public details?: unknown) { super(code); }
}
