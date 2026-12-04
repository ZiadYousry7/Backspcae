'use client';
import { useEffect, useState } from 'react';
import { api } from './api';
import { useI18n } from './i18n';

const cache = new Map<string, Promise<any[]>>();
/** Cached reference lists for filters and forms (scoped server-side to what the user may see). */
export function useLookup<T = any>(path: string | null): T[] {
  const [rows, setRows] = useState<T[]>([]);
  useEffect(() => {
    if (!path) return;
    if (!cache.has(path)) cache.set(path, api.get<T[]>(path).catch(() => { cache.delete(path); return []; }));
    let alive = true;
    cache.get(path)!.then((r) => alive && setRows(r as T[]));
    return () => { alive = false; };
  }, [path]);
  return rows;
}
export const invalidateLookups = () => cache.clear();

export const LK = {
  areas: '/areas?pageSize=500',
  coordinators: '/users?userType=COORDINATOR&pageSize=500',
  supervisors: '/users?userType=SUPERVISOR&pageSize=500',
  branches: '/branches?pageSize=500',
  skus: '/skus',
  categories: '/categories',
  units: '/units',
  roles: '/roles',
};
export const todayCairo = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
export const addDays = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

/** Unit code → unit name in the current language (falls back to the code while the list loads). */
export function useUnitName() {
  const units = useLookup<any>(LK.units);
  const { n } = useI18n();
  return (code?: string | null) => { const u = units.find((x) => x.code === code); return u ? n(u) : code ?? ''; };
}
