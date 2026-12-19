import type { PullResult, PushResult, Transport } from './types';

/** Minimal structural type so core does not depend on supabase-js at runtime. */
export interface RpcClient {
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;
}

export function supabaseTransport(client: RpcClient): Transport {
  return {
    async push(ops) {
      const { data, error } = await client.rpc('sync_push', { p_ops: ops });
      if (error) throw new Error(error.message);
      return data as PushResult[];
    },
    async pull(cursor, limit) {
      const { data, error } = await client.rpc('sync_pull', { p_cursor: cursor, p_limit: limit });
      if (error) throw new Error(error.message);
      const d = data as { rows: PullResult['rows']; cursor: number; has_more: boolean };
      return { rows: d.rows, cursor: Number(d.cursor), has_more: d.has_more };
    },
  };
}
