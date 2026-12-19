'use client';
import { useState, type FormEvent, type ReactNode } from 'react';
import type { ZodType } from 'zod';
import { fieldErrors, fromMinor, minorDigits, toMinor } from '@lp/core';
import { format } from 'date-fns';
import { Field, cx } from './ui';

export type Option = { value: string; label: string };
export type FieldType = 'text' | 'textarea' | 'number' | 'int' | 'money' | 'date' | 'time' | 'datetime' | 'select'
  | 'checkbox' | 'color' | 'tags' | 'multiselect' | 'weekdays' | 'url' | 'email';
export interface FieldSpec {
  name: string; label: string; type: FieldType;
  options?: Option[]; required?: boolean; placeholder?: string; hint?: string;
  /** money: field holding the ISO currency, or a fixed currency */
  currencyField?: string; currency?: string;
  span?: 1 | 2; min?: number; max?: number; step?: number; rows?: number;
  showIf?: (v: Values) => boolean; disabled?: boolean | ((v: Values) => boolean);
  allowEmpty?: boolean; // select: include an empty option
  clearWhenHidden?: boolean;
}
export type Values = Record<string, unknown>;

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const isoToLocalInput = (iso: unknown) => (typeof iso === 'string' && iso ? format(new Date(iso), "yyyy-MM-dd'T'HH:mm") : '');
export const localInputToIso = (v: string) => (v ? new Date(v).toISOString() : null);

function MoneyInput({ id, minor, currency, onChange, disabled }: { id: string; minor: unknown; currency: string; onChange: (m: number | null) => void; disabled?: boolean }) {
  const [text, setText] = useState(typeof minor === 'number' ? String(fromMinor(minor, currency)) : '');
  return (
    <div className="flex">
      <input id={id} className="input rounded-r-none" inputMode="decimal" value={text} disabled={disabled}
        onChange={(e) => {
          const t = e.target.value.replace(/[^\d.,-]/g, '');
          setText(t);
          if (!t.trim()) return onChange(null);
          const n = Number(t.replace(/,/g, ''));
          if (Number.isFinite(n)) onChange(toMinor(n, currency));
        }}
        placeholder={(0).toFixed(minorDigits(currency))} />
      <span className="inline-flex items-center rounded-r-xl border border-l-0 border-border bg-surface-2 px-2 text-xs text-muted">{currency}</span>
    </div>
  );
}

export function FieldInput({ spec, values, set }: { spec: FieldSpec; values: Values; set: (k: string, v: unknown) => void }) {
  const v = values[spec.name];
  const disabled = typeof spec.disabled === 'function' ? spec.disabled(values) : spec.disabled;
  return function renderField(id: string): ReactNode {
    switch (spec.type) {
      case 'textarea':
        return <textarea id={id} className="input" rows={spec.rows ?? 3} value={(v as string) ?? ''} placeholder={spec.placeholder} disabled={disabled} onChange={(e) => set(spec.name, e.target.value)} />;
      case 'number': case 'int':
        return <input id={id} className="input" type="number" inputMode="decimal" min={spec.min} max={spec.max} step={spec.step ?? (spec.type === 'int' ? 1 : 'any')} disabled={disabled}
          value={v === null || v === undefined ? '' : String(v)} placeholder={spec.placeholder}
          onChange={(e) => set(spec.name, e.target.value === '' ? null : spec.type === 'int' ? Math.trunc(Number(e.target.value)) : Number(e.target.value))} />;
      case 'money': {
        const cur = spec.currency ?? (spec.currencyField ? String(values[spec.currencyField] ?? 'EGP') : 'EGP');
        return <MoneyInput key={cur} id={id} minor={v} currency={cur} disabled={disabled} onChange={(m) => set(spec.name, m)} />;
      }
      case 'date':
        return <input id={id} className="input" type="date" value={(v as string) ?? ''} disabled={disabled} onChange={(e) => set(spec.name, e.target.value || null)} />;
      case 'time':
        return <input id={id} className="input" type="time" value={((v as string) ?? '').slice(0, 5)} disabled={disabled} onChange={(e) => set(spec.name, e.target.value || null)} />;
      case 'datetime':
        return <input id={id} className="input" type="datetime-local" value={isoToLocalInput(v)} disabled={disabled} onChange={(e) => set(spec.name, localInputToIso(e.target.value))} />;
      case 'select':
        return (
          <select id={id} className="input" value={(v as string) ?? ''} disabled={disabled} onChange={(e) => set(spec.name, e.target.value || null)}>
            {(spec.allowEmpty || !spec.required) && <option value="">{spec.placeholder ?? '—'}</option>}
            {spec.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        );
      case 'multiselect': {
        const arr = Array.isArray(v) ? (v as string[]) : [];
        return (
          <div id={id} className="flex flex-wrap gap-1.5">
            {spec.options?.map((o) => {
              const on = arr.includes(o.value);
              return <button type="button" key={o.value} disabled={disabled} onClick={() => set(spec.name, on ? arr.filter((x) => x !== o.value) : [...arr, o.value])}
                className={cx('chip border', on ? 'border-blue bg-blue-soft' : 'border-border text-muted')}>{o.label}</button>;
            })}
            {!spec.options?.length && <span className="text-xs text-muted">No options available</span>}
          </div>
        );
      }
      case 'weekdays': {
        const arr = Array.isArray(v) ? (v as number[]) : [];
        return (
          <div id={id} className="flex flex-wrap gap-1">
            {WEEKDAYS.map((d, i) => {
              const on = arr.includes(i);
              return <button type="button" key={d} disabled={disabled} onClick={() => set(spec.name, on ? arr.filter((x) => x !== i) : [...arr, i].sort())}
                className={cx('h-8 w-10 rounded-lg border text-xs', on ? 'border-blue bg-blue-soft font-semibold' : 'border-border text-muted')}>{d}</button>;
            })}
          </div>
        );
      }
      case 'tags': {
        const arr = Array.isArray(v) ? (v as string[]) : [];
        return <input id={id} className="input" value={arr.join(', ')} placeholder={spec.placeholder ?? 'Comma separated'} disabled={disabled}
          onChange={(e) => set(spec.name, e.target.value.split(',').map((s) => s.trim()).filter(Boolean))} />;
      }
      case 'checkbox':
        return (
          <label className="flex items-center gap-2 text-sm">
            <input id={id} type="checkbox" className="h-4 w-4 accent-[var(--blue)]" checked={Boolean(v)} disabled={disabled} onChange={(e) => set(spec.name, e.target.checked)} />
            {spec.placeholder ?? 'Yes'}
          </label>
        );
      case 'color':
        return <input id={id} type="color" className="h-9 w-16 cursor-pointer rounded-lg border border-border bg-surface" value={(v as string) ?? '#6B8AFD'} disabled={disabled} onChange={(e) => set(spec.name, e.target.value)} />;
      default:
        return <input id={id} className="input" type={spec.type === 'url' ? 'url' : spec.type === 'email' ? 'email' : 'text'} value={(v as string) ?? ''} placeholder={spec.placeholder} disabled={disabled} onChange={(e) => set(spec.name, e.target.value)} />;
    }
  };
}

/** Normalizes form values before validation/sync: '' → null for non-required text. */
export function normalize(fields: FieldSpec[], values: Values): Values {
  const out: Values = { ...values };
  for (const f of fields) {
    const v = out[f.name];
    if (typeof v === 'string') { const t = v.trim(); out[f.name] = t === '' && !f.required ? null : t; }
    if (f.clearWhenHidden && f.showIf && !f.showIf(values)) out[f.name] = f.type === 'tags' || f.type === 'multiselect' ? [] : null;
  }
  return out;
}

export function EntityForm({ fields, initial, schema, onSubmit, submitLabel = 'Save', onCancel, children, extraValidate }: {
  fields: FieldSpec[]; initial: Values; schema?: ZodType; onSubmit: (v: Values) => Promise<void> | void;
  submitLabel?: string; onCancel?: () => void; children?: (v: Values, set: (k: string, val: unknown) => void) => ReactNode;
  extraValidate?: (v: Values) => Record<string, string>;
}) {
  const [values, setValues] = useState<Values>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: unknown) => setValues((s) => ({ ...s, [k]: v }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = normalize(fields, values);
    const errs: Record<string, string> = {};
    for (const f of fields) {
      if (f.required && (!f.showIf || f.showIf(clean)) && (clean[f.name] === null || clean[f.name] === undefined || clean[f.name] === '')) errs[f.name] = 'Required';
    }
    if (schema) {
      const r = schema.safeParse(clean);
      if (!r.success) Object.assign(errs, fieldErrors(r.error));
    }
    Object.assign(errs, extraValidate?.(clean) ?? {});
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try { await onSubmit(clean); } finally { setBusy(false); }
  };

  const visible = fields.filter((f) => !f.showIf || f.showIf(values));
  const unknownErrors = Object.entries(errors).filter(([k]) => !visible.some((f) => f.name === k));
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {visible.map((f) => (
          <Field key={f.name} label={f.label + (f.required ? ' *' : '')} error={errors[f.name]} hint={f.hint}
            className={f.span === 1 ? '' : f.type === 'textarea' || f.type === 'multiselect' || f.type === 'tags' || f.span === 2 ? 'sm:col-span-2' : ''}>
            {FieldInput({ spec: f, values, set })}
          </Field>
        ))}
      </div>
      {children?.(values, set)}
      {unknownErrors.length > 0 && (
        <div className="rounded-xl bg-coral-soft p-3 text-sm" role="alert">{unknownErrors.map(([k, m]) => <div key={k}>{k === '_' ? m : `${k.replace(/_/g, ' ')}: ${m}`}</div>)}</div>
      )}
      <div className="flex justify-end gap-2">
        {onCancel && <button type="button" className="btn-outline" onClick={onCancel}>Cancel</button>}
        <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Saving…' : submitLabel}</button>
      </div>
    </form>
  );
}

export const opts = (list: readonly string[], labels?: Record<string, string>): Option[] =>
  list.map((v) => ({ value: v, label: labels?.[v] ?? v.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) }));
