// Shared synchronization contract (web IndexedDB, mobile SQLite, tests in-memory).

export type AnyRow = Record<string, unknown> & { id: string; version?: number; deleted_at?: string | null };
export type OpType = 'insert' | 'update' | 'delete';
export type OpStatus = 'pending' | 'inflight' | 'conflict' | 'failed';

export interface SyncOp {
  op_id: string;
  seq: number;                 // local FIFO order
  entity: string;
  entity_id: string;
  type: OpType;
  patch: Record<string, unknown>;
  base?: Record<string, unknown>;   // values of patched fields as last seen from server
  base_version?: number;
  user_id: string;
  local_ts: string;
  status: OpStatus;
  attempts: number;
  next_attempt_at: number;     // epoch ms
  last_error?: string;
  conflict?: { fields: string[]; server_row: AnyRow };
}

export type PushResult =
  | { op_id: string; status: 'applied'; row: AnyRow; replayed?: boolean }
  | { op_id: string; status: 'conflict'; fields: string[]; row: AnyRow }
  | { op_id: string; status: 'rejected'; code?: string; message: string };

export interface PullResult { rows: { entity: string; row: AnyRow; seq: number }[]; cursor: number; has_more: boolean }

export interface Transport {
  push(ops: Pick<SyncOp, 'op_id' | 'entity' | 'entity_id' | 'type' | 'patch' | 'base' | 'base_version'>[]): Promise<PushResult[]>;
  pull(cursor: number, limit: number): Promise<PullResult>;
}

export interface LocalStore {
  get(entity: string, id: string): Promise<AnyRow | undefined>;
  put(entity: string, rows: AnyRow[]): Promise<void>;
  remove(entity: string, id: string): Promise<void>;
  ops(): Promise<SyncOp[]>;
  saveOp(op: SyncOp): Promise<void>;
  deleteOp(opId: string): Promise<void>;
  /** Runs fn atomically (IndexedDB / SQLite transaction). */
  transact<T>(fn: () => Promise<T>): Promise<T>;
  getMeta<T>(key: string): Promise<T | undefined>;
  setMeta(key: string, value: unknown): Promise<void>;
}

export type SyncState = 'offline' | 'idle' | 'syncing' | 'synced' | 'error';
export interface SyncStatus {
  state: SyncState;
  online: boolean;
  pending: number;
  conflicts: number;
  lastSyncAt: string | null;
  lastError: string | null;
}

export interface Rejection { op_id: string; entity: string; entity_id: string; type: OpType; message: string; code?: string; at: string }
export interface SyncLogEntry { at: string; pushed: number; applied: number; conflicts: number; rejected: number; pulled: number; error?: string; ms: number }
