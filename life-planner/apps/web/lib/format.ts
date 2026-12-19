import { format, formatDistanceToNow } from 'date-fns';
import { formatMoney, parseDateKey } from '@lp/core';

export const fmtDate = (d: string | null | undefined, f = 'd MMM yyyy') => (d ? format(parseDateKey(d), f) : '—');
export const fmtDateTime = (iso: string | null | undefined) => (iso ? format(new Date(iso), 'd MMM yyyy, HH:mm') : '—');
export const fmtTime = (iso: string | null | undefined) => (iso ? format(new Date(iso), 'HH:mm') : '');
export const ago = (iso: string | null | undefined) => (iso ? formatDistanceToNow(new Date(iso), { addSuffix: true }) : '—');
export const money = (minor: number | null | undefined, currency: string | null | undefined) =>
  minor === null || minor === undefined || !currency ? '—' : formatMoney(minor, currency);
export const pct = (n: number) => `${Math.round(n)}%`;
export const label = (s: string | null | undefined) => (s ? s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) : '—');
export const hours = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h${min % 60 ? ` ${min % 60}m` : ''}` : `${min}m`);
/** Monday-or-configured week start → date-fns weekStartsOn */
export const weekStartsOn = (ws: number | null | undefined) => ((ws ?? 6) % 7) as 0 | 1 | 2 | 3 | 4 | 5 | 6;
