// Test double that mirrors public.sync_push / sync_pull semantics (idempotency, 3-way merge, conflicts, rejections).
import type { AnyRow, PullResult, PushResult, Transport } from '../src/sync/types';

export class FakeServer {
  rows = new Map<string, AnyRow & { __entity: string; server_seq: number }>();
  processed = new Map<string, PushResult>();
  seq = 0;
  online = true;
  failNextPush = 0;
  rejectWhen?: (entity: string, patch: Record<string, unknown>) => string | null;

  transport(userId: string): Transport {
    return {
      push: async (ops) => {
        if (!this.online) throw new TypeError('Failed to fetch');
        if (this.failNextPush > 0) { this.failNextPush--; throw new Error('503 Service Unavailable'); }
        return ops.map((op) => {
          const prior = this.processed.get(op.op_id);
          if (prior) return { ...prior, replayed: true } as PushResult;
          const key = `${op.entity}:${op.entity_id}`;
          const cur = this.rows.get(key);
          const reason = this.rejectWhen?.(op.entity, op.patch) ?? null;
          if (reason) return { op_id: op.op_id, status: 'rejected', code: '23514', message: reason } as PushResult;
          let res: PushResult;
          if (op.type === 'insert') {
            const row = { ...op.patch, id: op.entity_id, owner_id: userId, version: 1, server_seq: ++this.seq, __entity: op.entity, deleted_at: null };
            this.rows.set(key, row);
            res = { op_id: op.op_id, status: 'applied', row: strip(row) };
          } else {
            if (!cur) return { op_id: op.op_id, status: 'rejected', code: '42501', message: 'Record not found' } as PushResult;
            const conflicts = Object.keys(op.patch).filter((k) => op.base && k in op.base && cur[k] !== op.base[k] && cur[k] !== op.patch[k]);
            if (conflicts.length) {
              res = { op_id: op.op_id, status: 'conflict', fields: conflicts, row: strip(cur) };
            } else {
              const next = { ...cur, ...op.patch, version: (cur.version ?? 0) + 1, server_seq: ++this.seq };
              this.rows.set(key, next);
              res = { op_id: op.op_id, status: 'applied', row: strip(next) };
            }
          }
          if ((res as PushResult).status !== 'rejected') this.processed.set(op.op_id, res);
          return res;
        });
      },
      pull: async (cursor, limit): Promise<PullResult> => {
        if (!this.online) throw new TypeError('Failed to fetch');
        const rows = [...this.rows.values()].filter((r) => r.server_seq > cursor).sort((a, b) => a.server_seq - b.server_seq).slice(0, limit);
        const last = rows[rows.length - 1];
        return { rows: rows.map((r) => ({ entity: r.__entity, row: strip(r), seq: r.server_seq })), cursor: last ? last.server_seq : cursor, has_more: rows.length === limit };
      },
    };
  }
  get(entity: string, id: string) { const r = this.rows.get(`${entity}:${id}`); return r ? strip(r) : undefined; }
}

function strip(r: AnyRow & { __entity?: string }) { const { __entity, ...rest } = r; void __entity; return rest as AnyRow; }
