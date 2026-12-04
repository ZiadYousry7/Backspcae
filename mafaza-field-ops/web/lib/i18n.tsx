'use client';
import { createContext, useContext } from 'react';
import { ar } from './i18n.ar';
import { en } from './i18n.en';

export type Lang = 'ar' | 'en';
const dicts = { ar, en };
const Ctx = createContext<Lang>('ar');

export function I18nProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return <Ctx.Provider value={lang}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const lang = useContext(Ctx);
  const d = dicts[lang] as Record<string, string>;
  const t = (k: string, vars?: Record<string, string | number>) => {
    let s = d[k] ?? (en as Record<string, string>)[k] ?? k;
    if (vars) for (const [a, b] of Object.entries(vars)) s = s.replace(`{${a}}`, String(b));
    return s;
  };
  /** Picks the localized name from a record with xxxAr / xxxEn fields. */
  const n = (row: Record<string, any> | null | undefined, base = 'name') => (row ? (lang === 'ar' ? row[`${base}Ar`] ?? row[`${base}En`] : row[`${base}En`] || row[`${base}Ar`]) ?? '' : '');
  const setLang = (l: Lang) => { document.cookie = `lang=${l}; path=/; max-age=31536000; samesite=strict`; window.location.reload(); };
  const fmtDate = (v?: string | Date | null, withTime = true) => {
    if (!v) return '—';
    const d = new Date(v);
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'Africa/Cairo', dateStyle: 'medium', ...(withTime ? { timeStyle: 'short' } : {}) }).format(d);
  };
  const fmtNum = (v?: number | null, digits = 0) => (v === null || v === undefined ? '—' : new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en-US', { maximumFractionDigits: digits }).format(v));
  /** Server error messages come in both languages. */
  const err = (e: unknown) => {
    const x = e as { status?: number; message?: string; messageAr?: string; details?: unknown };
    const m = (lang === 'ar' && x.messageAr) || x.message || String(e);
    // Details help only when the user can fix the input (validation, conflict); never show raw internals such as missing permission names.
    if (!x.details || ![400, 409, 422].includes(x.status ?? 0)) return m;
    const flat = (v: unknown): string[] => (Array.isArray(v) ? v.flatMap(flat) : v && typeof v === 'object' ? Object.values(v).flatMap(flat) : v === null || v === undefined ? [] : [String(v)]);
    const det = flat(x.details).slice(0, 5).join(' · ');
    return det ? `${m}: ${det}` : m;
  };
  /** Risk / integrity reason → plain-language label in the current language (falls back to code + server detail). */
  const risk = (x: string | { code: string; detail?: string }) => {
    const code = typeof x === 'string' ? x : x.code;
    const label = d[`risk.${code}`] ?? (en as Record<string, string>)[`risk.${code}`];
    return label ?? (typeof x === 'string' ? x : `${x.code}${x.detail ? ` — ${x.detail}` : ''}`);
  };
  /** Translation if one exists, otherwise the given fallback (e.g. a server-side English description). */
  const tOr = (k: string, fallback: string) => d[k] ?? (en as Record<string, string>)[k] ?? fallback;
  return { lang, t, tOr, n, setLang, fmtDate, fmtNum, err, risk, dir: lang === 'ar' ? 'rtl' : 'ltr' };
}
