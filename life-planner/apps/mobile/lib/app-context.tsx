import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import * as Crypto from 'expo-crypto';
import { deleteDatabaseAsync, openDatabaseAsync } from 'expo-sqlite';
import type { User } from '@supabase/supabase-js';
import { SqliteStore, SyncEngine, supabaseTransport, type AnyRow, type Rejection, type SyncStatus } from '@lp/core';
import { supabase } from './supabase';

interface AppCtx {
  user: User; store: SqliteStore; engine: SyncEngine; status: SyncStatus;
  tick: (entity: string) => number; syncNow: () => Promise<void>; signOut: (force?: boolean) => Promise<{ blocked: number } | void>;
}
const Ctx = createContext<AppCtx | null>(null);
export const useApp = () => { const c = useContext(Ctx); if (!c) throw new Error('useApp outside AppProvider'); return c; };
const dbFile = (uid: string) => `lp_${uid}.db`;
let online = true;

/** Opens the user's private SQLite database and runs the sync engine (same engine as web). */
export function AppProvider({ user, children, onSignedOut }: { user: User; children: ReactNode; onSignedOut: () => void }) {
  const [ready, setReady] = useState<{ store: SqliteStore; engine: SyncEngine } | null>(null);
  const [ticks, setTicks] = useState<Record<string, number>>({});
  const [status, setStatus] = useState<SyncStatus>({ state: 'idle', online: true, pending: 0, conflicts: 0, lastSyncAt: null, lastError: null });
  const seen = useRef<string | null>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const db = await openDatabaseAsync(dbFile(user.id));
      const store = new SqliteStore(db);
      const engine = new SyncEngine({ store, userId: user.id, transport: supabaseTransport(supabase()), isOnline: () => online, uuid: () => Crypto.randomUUID() });
      await engine.init();
      seen.current = (await engine.rejections())[0]?.op_id ?? '';
      if (alive) setReady({ store, engine });
    })();
    return () => { alive = false; };
  }, [user.id]);

  const syncNow = useCallback(async () => {
    if (!ready) return;
    await ready.engine.sync();
    const rej: Rejection[] = await ready.engine.rejections();
    if (rej[0] && seen.current !== null && rej[0].op_id !== seen.current) Alert.alert('Change refused by server', `${rej[0].entity.replace(/_/g, ' ')}: ${rej[0].message}. It was rolled back.`);
    seen.current = rej[0]?.op_id ?? '';
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    let alive = true;
    const offRows = ready.engine.onRows((e) => {
      setTicks((t) => ({ ...t, [e]: (t[e] ?? 0) + 1 }));
      if (debounce.current) clearTimeout(debounce.current);
      debounce.current = setTimeout(() => { if (alive) void syncNow(); }, 1500);
    });
    const offStatus = ready.engine.onStatus((s) => setStatus({ ...s }));
    const offNet = NetInfo.addEventListener((s) => { const was = online; online = s.isConnected !== false && s.isInternetReachable !== false; if (was !== online) void syncNow(); });
    const app = AppState.addEventListener('change', (s) => { if (s === 'active') void syncNow(); });
    const iv = setInterval(() => { if (AppState.currentState === 'active') void syncNow(); }, 30_000);
    void syncNow();
    return () => { alive = false; offRows(); offStatus(); offNet(); app.remove(); clearInterval(iv); };
  }, [ready, syncNow]);

  const signOut = useCallback(async (force = false) => {
    if (!ready) return;
    const pending = (await ready.store.ops()).length;
    if (pending && !force) return { blocked: pending };
    await supabase().auth.signOut({ scope: 'local' }).catch(() => undefined);
    await ready.store.wipe();
    await deleteDatabaseAsync(dbFile(user.id)).catch(() => undefined); // personal data never stays on the device
    onSignedOut();
  }, [ready, user.id, onSignedOut]);

  const tick = useCallback((e: string) => ticks[e] ?? 0, [ticks]);
  const value = useMemo(() => (ready ? { user, ...ready, status, tick, syncNow, signOut } : null), [ready, user, status, tick, syncNow, signOut]);
  if (!value) return null;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useRows<T = AnyRow>(entity: string): T[] | undefined {
  const { store, tick } = useApp();
  const t = tick(entity);
  const [rows, setRows] = useState<{ t: number; list: T[] } | undefined>(undefined);
  useEffect(() => { let alive = true; void store.all<T>(entity).then((list) => { if (alive) setRows({ t, list }); }); return () => { alive = false; }; }, [store, entity, t]);
  return rows?.list;
}

export function useMutate() {
  const { engine } = useApp();
  const wrap = <A extends unknown[], R>(fn: (...a: A) => Promise<R>) => async (...a: A): Promise<R | undefined> => {
    try { return await fn(...a); } catch (e) { Alert.alert('Could not save', (e as Error).message); return undefined; }
  };
  return useMemo(() => ({
    create: wrap((entity: string, v: Record<string, unknown>) => engine.create(entity, v)),
    update: wrap((entity: string, id: string, p: Record<string, unknown>) => engine.update(entity, id, p)),
    remove: wrap((entity: string, id: string) => engine.remove(entity, id)),
  }), [engine]); // eslint-disable-line react-hooks/exhaustive-deps
}
