// Money is always integer minor units + ISO currency. Never mix currencies.

export interface Money { amount_minor: number; currency: string }

export class CurrencyMismatchError extends Error {
  constructor(a: string, b: string) {
    super(`Cannot combine ${a} and ${b} without an explicit exchange rate`);
    this.name = 'CurrencyMismatchError';
  }
}

const MINOR_DIGITS: Record<string, number> = { KWD: 3, BHD: 3, OMR: 3, JPY: 0 };
export const minorDigits = (currency: string) => MINOR_DIGITS[currency] ?? 2;

export function toMinor(major: number | string, currency: string): number {
  const n = typeof major === 'string' ? Number(major.replace(/,/g, '')) : major;
  if (!Number.isFinite(n)) throw new Error('Invalid amount');
  return Math.round(n * 10 ** minorDigits(currency));
}

export function fromMinor(minor: number, currency: string): number {
  return minor / 10 ** minorDigits(currency);
}

export function formatMoney(minor: number, currency: string, locale = 'en-US'): string {
  const d = minorDigits(currency);
  return new Intl.NumberFormat(locale, { style: 'currency', currency, minimumFractionDigits: d, maximumFractionDigits: d })
    .format(fromMinor(minor, currency));
}

/** Adds amounts of the SAME currency; throws on mismatch. */
export function addMoney(a: Money, b: Money): Money {
  if (a.currency !== b.currency) throw new CurrencyMismatchError(a.currency, b.currency);
  return { amount_minor: a.amount_minor + b.amount_minor, currency: a.currency };
}

/** Groups and sums by currency — the only safe way to "total" mixed-currency lists. */
export function sumByCurrency<T>(items: T[], pick: (t: T) => Money): Record<string, number> {
  const out: Record<string, number> = {};
  for (const it of items) {
    const m = pick(it);
    out[m.currency] = (out[m.currency] ?? 0) + m.amount_minor;
  }
  return out;
}

export interface Rate { base: string; quote: string; rate: number }

/** Converts using an explicit rate (direct or inverse). Throws if no rate is available. */
export function convert(m: Money, to: string, rates: Rate[]): Money {
  if (m.currency === to) return m;
  const direct = rates.find((r) => r.base === m.currency && r.quote === to);
  const inverse = rates.find((r) => r.base === to && r.quote === m.currency);
  const rate = direct ? direct.rate : inverse ? 1 / inverse.rate : undefined;
  if (!rate) throw new CurrencyMismatchError(m.currency, to);
  const major = fromMinor(m.amount_minor, m.currency) * rate;
  return { amount_minor: toMinor(major, to), currency: to };
}
