'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { SyncEngine, supabaseTransport, type AnyRow, type Rejection, type SyncStatus } from '@lp/core';
import { supabase } from './supabase/client';
import { DexieStore, deleteUserDb } from './dexie-store';
import { toast } from './toast';

interface AppCtx {
  user: User;
  store: DexieStore;
  engine: SyncEngine;
  status: SyncStatus;
  /** bumps when rows of an entity change (local or remote) */
  tick: (entity: string) => number;
  syncNow: () => Promise<void>;
  signOut: (force?: boolean) => Promise<{ blocked: number } | void>;
}

const Ctx = createContext<AppCtx | null>(null);
export const useApp = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp outside AppProvider');
  return c;
};

const SYNC_INTERVAL_MS = 30_000;

export function AppProvider({ user, children }: { user: User; children: ReactNode }) {
  const [ticks, setTicks] = useState<Record<string, number>>({});
  const [status, setStatus] = useState<SyncStatus>({ state: 'idle', online: true, pending: 0, conflicts: 0, lastSyncAt: null, lastError: null });
  const { store, engine } = useMemo(() => {
    const store = new DexieStore(user.id);
    const engine = new SyncEngine({
      store, userId: user.id, transport: supabaseTransport(supabase()),
      isOnline: () => typeof navigator === 'undefined' || navigator.onLine,
    });
    return { store, engine };
  }, [user.id]);
  const seenRejections = useRef<string | null>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  const syncNow = useCallback(async () => {
    await engine.sync();
    const rej: Rejection[] = await engine.rejections();
    const newest = rej[0];
    if (newest && seenRejections.current !== null && newest.op_id !== seenRejections.current) {
      toast.error(`Server refused a change (${newest.entity.replace(/_/g, ' ')}): ${newest.message}. It was rolled back.`);
    }
    seenRejections.current = newest?.op_id ?? '';
  }, [engine]);

  useEffect(() => {
    let alive = true;
    const offRows = engine.onRows((entity) => {
      setTicks((t) => ({ ...t, [entity]: (t[entity] ?? 0) + 1 }));
      // local write → push soon (debounced)
      if (debounce.current) clearTimeout(debounce.current);
      debounce.current = setTimeout(() => { if (alive) void syncNow(); }, 1500);
    });
    const offStatus = engine.onStatus((s) => setStatus({ ...s }));
    void (async () => {
      await engine.init();
      seenRejections.current = (await engine.rejections())[0]?.op_id ?? '';
      if (alive) await syncNow();
    })();
    const iv = setInterval(() => { if (document.visibilityState === 'visible') void syncNow(); }, SYNC_INTERVAL_MS);
    const onOnline = () => void syncNow();
    const onOffline = () => void syncNow(); // refresh status to Offline
    const onVis = () => { if (document.visibilityState === 'visible') void syncNow(); };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      alive = false; offRows(); offStatus(); clearInterval(iv);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [engine, syncNow]);

  const signOut = useCallback(async (force = false) => {
    const pending = (await store.ops()).length;
    if (pending && !force) return { blocked: pending };
    await supabase().auth.signOut({ scope: 'local' }).catch(() => undefined);
    store.close();
    await deleteUserDb(user.id); // personal data never lingers on a shared device
    window.location.assign('/login');
  }, [store, user.id]);

  const tick = useCallback((e: string) => ticks[e] ?? 0, [ticks]);
  const value = useMemo(() => ({ user, store, engine, status, tick, syncNow, signOut }), [user, store, engine, status, tick, syncNow, signOut]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Live local query. Re-runs when the entity changes. `undefined` while loading. */
export function useRows<T = AnyRow>(entity: string): T[] | undefined {
  const { store, tick } = useApp();
  const t = tick(entity);
  const [rows, setRows] = useState<T[] | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    void store.all<T>(entity).then((r) => { if (alive) setRows(r); });
    return () => { alive = false; };
  }, [store, entity, t]);
  return rows;
}

export function useRow<T = AnyRow>(entity: string, id: string | null | undefined): T | null | undefined {
  const { store, tick } = useApp();
  const t = tick(entity);
  const [row, setRow] = useState<T | null | undefined>(undefined);
  useEffect(() => {
    if (!id) return;
    let alive = true;
    void store.get(entity, id).then((r) => { if (alive) setRow(r && !r.deleted_at ? (r as T) : null); });
    return () => { alive = false; };
  }, [store, entity, id, t]);
  return id ? row : null;
}

/** Local-first writes. Errors surface as toasts and are re-thrown. */
export function useMutate() {
  const { engine } = useApp();
  return useMemo(() => ({
    create: async <T extends Record<string, unknown>>(entity: string, values: T) => {
      try { return await engine.create(entity, values); } catch (e) { toast.error(String((e as Error).message)); throw e; }
    },
    update: async (entity: string, id: string, patch: Record<string, unknown>) => {
      try { return await engine.update(entity, id, patch); } catch (e) { toast.error(String((e as Error).message)); throw e; }
    },
    remove: async (entity: string, id: string) => {
      try { await engine.remove(entity, id); } catch (e) { toast.error(String((e as Error).message)); throw e; }
    },
  }), [engine]);
}
