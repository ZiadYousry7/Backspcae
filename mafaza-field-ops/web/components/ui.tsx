'use client';
import { useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n';

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' | 'ghost'; size?: 'sm' | 'md'; busy?: boolean };
export function Button({ variant = 'primary', size = 'md', busy, className = '', children, disabled, ...p }: BtnProps) {
  const v = { primary: 'bg-brand-600 text-white hover:bg-brand-700', secondary: 'bg-white border border-slate-300 hover:bg-slate-50', danger: 'bg-red-600 text-white hover:bg-red-700', ghost: 'hover:bg-slate-100' }[variant];
  const s = size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-2 text-sm';
  return <button {...p} disabled={disabled || busy} className={`inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition disabled:opacity-50 ${v} ${s} ${className}`}>{busy ? '…' : null}{children}</button>;
}

export function Field({ label, error, children, hint }: { label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-red-600">{error}</span>}
    </label>
  );
}
const inputCls = 'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-brand-500 disabled:bg-slate-100';
export const Input = (p: React.InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={`${inputCls} ${p.className ?? ''}`} />;
export const Textarea = (p: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea rows={3} {...p} className={`${inputCls} ${p.className ?? ''}`} />;
export function Select({ options, placeholder, ...p }: React.SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string; label: string }[]; placeholder?: string }) {
  return (
    <select {...p} className={`${inputCls} ${p.className ?? ''}`}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

const TONE: Record<string, string> = {
  ACTIVE: 'green', ACCEPTED: 'green', AUTHORIZED: 'green', COMPLETED: 'green', VERIFIED: 'green', APPROVED: 'green', LIVE: 'green', RESOLVED: 'green', NORMAL: 'green', AVAILABLE: 'green', LINKED: 'green', IN_VISIT: 'blue',
  PENDING: 'amber', REQUIRES_REVIEW: 'amber', WARNING: 'amber', STALE: 'amber', IN_PROGRESS: 'blue', PLANNED: 'slate', ACKNOWLEDGED: 'blue', OPEN: 'amber', HIGH: 'orange', NOT_CHECKED: 'slate',
  REJECTED: 'red', DISABLED: 'red', REVOKED: 'red', MISSED: 'red', SUSPICIOUS: 'red', RESTRICTED: 'red', CRITICAL: 'red', LOCKED: 'red', ZERO_PHYSICAL_STOCK: 'red', NOT_AVAILABLE_FOR_SALE: 'orange',
};
const TONES: Record<string, string> = { green: 'bg-emerald-50 text-emerald-700 ring-emerald-200', amber: 'bg-amber-50 text-amber-800 ring-amber-200', red: 'bg-red-50 text-red-700 ring-red-200',
  blue: 'bg-sky-50 text-sky-700 ring-sky-200', orange: 'bg-orange-50 text-orange-700 ring-orange-200', slate: 'bg-slate-100 text-slate-700 ring-slate-200' };
export function Badge({ value, label }: { value?: string | null; label?: string }) {
  const { t } = useI18n();
  if (!value) return <span className="text-slate-400">—</span>;
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${TONES[TONE[value] ?? 'slate']}`}>{label ?? t(`st.${value}`)}</span>;
}

export function Card({ title, actions, children, className = '' }: { title?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>
      {(title || actions) && <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3"><h2 className="text-sm font-semibold">{title}</h2><div className="flex gap-2">{actions}</div></div>}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Kpi({ label, value, sub, tone = 'slate' }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: 'slate' | 'green' | 'red' | 'amber' | 'blue' }) {
  const c = { slate: 'text-ink', green: 'text-emerald-700', red: 'text-red-700', amber: 'text-amber-700', blue: 'text-sky-700' }[tone];
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className={`num mt-1 text-2xl font-semibold ${c}`}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

export function PageHeader({ title, actions, children }: { title: string; actions?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-xl font-semibold">{title}</h1>{children}</div>
      <div className="no-print flex flex-wrap gap-2">{actions}</div>
    </div>
  );
}

export function Modal({ open, title, onClose, children, footer, wide }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    if (open) window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[1000] flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className={`mt-8 w-full ${wide ? 'max-w-5xl' : 'max-w-xl'} rounded-xl bg-white shadow-xl`}>
        <div className="flex items-center justify-between border-b px-5 py-3"><h3 className="font-semibold">{title}</h3><button onClick={onClose} className="text-slate-400 hover:text-slate-700" aria-label="close">✕</button></div>
        <div className="max-h-[75vh] overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function ErrorBox({ error }: { error: unknown }) {
  const { err } = useI18n();
  if (!error) return null;
  return <div className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{err(error)}</div>;
}

let pushToast: ((m: string, tone?: 'ok' | 'err') => void) | null = null;
export const toast = (m: string, tone: 'ok' | 'err' = 'ok') => pushToast?.(m, tone);
export function Toaster() {
  const [items, setItems] = useState<{ id: number; m: string; tone: string }[]>([]);
  useEffect(() => {
    pushToast = (m, tone = 'ok') => { const id = Date.now() + Math.random(); setItems((x) => [...x, { id, m, tone }]); setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 4500); };
    return () => { pushToast = null; };
  }, []);
  return (
    <div className="pointer-events-none fixed bottom-4 start-4 z-[2000] space-y-2" aria-live="polite">
      {items.map((i) => <div key={i.id} className={`pointer-events-auto rounded-lg px-4 py-2 text-sm text-white shadow-lg ${i.tone === 'err' ? 'bg-red-600' : 'bg-slate-800'}`}>{i.m}</div>)}
    </div>
  );
}

/** Prompt-for-reason confirmation used by every sensitive action (reason is sent to the audited API). */
export function useReasonPrompt() {
  const { t } = useI18n();
  const [state, setState] = useState<{ title: string; resolve: (v: string | null) => void; min: number } | null>(null);
  const [text, setText] = useState('');
  const ask = (title: string, min = 3) => new Promise<string | null>((resolve) => { setText(''); setState({ title, resolve, min }); });
  const node = state && (
    <Modal open title={state.title} onClose={() => { state.resolve(null); setState(null); }}
      footer={<><Button variant="secondary" onClick={() => { state.resolve(null); setState(null); }}>{t('cancel')}</Button>
        <Button disabled={text.trim().length < state.min} onClick={() => { state.resolve(text.trim()); setState(null); }}>{t('confirm')}</Button></>}>
      <Field label={t('reason')}><Textarea autoFocus value={text} onChange={(e) => setText(e.target.value)} /></Field>
    </Modal>
  );
  return { ask, node };
}
