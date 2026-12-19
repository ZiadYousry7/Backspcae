'use client';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { toast, type ToastItem } from '@/lib/toast';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="h1">{title}</h1>
        {subtitle && <p className="muted mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, actions, children, className }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('card', className)}>
      {(title || actions) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h2 className="text-sm font-semibold">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, hint, tone = 'blue' }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'blue' | 'green' | 'yellow' | 'coral' | 'lavender' }) {
  const bg = { blue: 'bg-blue-soft', green: 'bg-green-soft', yellow: 'bg-yellow-soft', coral: 'bg-coral-soft', lavender: 'bg-lavender-soft' }[tone];
  return (
    <div className={cx('rounded-2xl p-4', bg)}>
      <div className="text-xs font-medium text-muted">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{value}</div>
      {hint && <div className="mt-1 text-xs text-muted">{hint}</div>}
    </div>
  );
}

export function Badge({ children, color, className }: { children: ReactNode; color?: string; className?: string }) {
  return (
    <span className={cx('chip', className)} style={color ? { background: `${color}26`, color: 'var(--text)', boxShadow: `inset 0 0 0 1px ${color}66` } : undefined}>
      {color && <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />}
      {children}
    </span>
  );
}

export function Progress({ value, color = 'var(--green)', className }: { value: number; color?: string; className?: string }) {
  const v = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  return (
    <div className={cx('h-2 w-full overflow-hidden rounded-full bg-surface-2', className)} role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full transition-all" style={{ width: `${v}%`, background: color }} />
    </div>
  );
}

export function Empty({ title, hint, action }: { title: string; hint?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border px-6 py-10 text-center">
      <div className="text-sm font-medium">{title}</div>
      {hint && <div className="muted mt-1 max-w-md">{hint}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 p-6 text-sm text-muted" role="status">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-border border-t-blue" /> {label}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} onCancel={(e) => { e.preventDefault(); onClose(); }}
      className={cx('m-auto max-h-[92vh] w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl border border-border bg-surface p-0 text-text shadow-2xl backdrop:bg-black/40', wide ? 'max-w-4xl' : 'max-w-xl')}>
      {open && (
        <div className="flex max-h-[92vh] flex-col">
          <div className="flex items-center justify-between border-b border-border px-5 py-3">
            <h2 className="h2">{title}</h2>
            <button className="btn-ghost p-1.5" onClick={onClose} aria-label="Close"><X size={18} /></button>
          </div>
          <div className="overflow-y-auto px-5 py-4">{children}</div>
          {footer && <div className="flex justify-end gap-2 border-t border-border px-5 py-3">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange, className }: { tabs: { id: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div role="tablist" className={cx('flex gap-1 overflow-x-auto rounded-xl bg-surface-2 p-1', className)}>
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)}
          className={cx('whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors', value === t.id ? 'bg-surface text-text shadow-sm' : 'text-muted hover:text-text')}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, error, children, hint, className }: { label: string; error?: string; hint?: string; children: (id: string) => ReactNode; className?: string }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="label">{label}</label>
      {children(id)}
      {hint && !error && <p className="mt-1 text-xs text-muted">{hint}</p>}
      {error && <p className="mt-1 text-xs text-coral" role="alert">{error}</p>}
    </div>
  );
}

export function Confirm({ label, message, onConfirm, className = 'btn-ghost text-coral', children }: { label?: string; message: string; onConfirm: () => void | Promise<void>; className?: string; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>{children ?? label ?? 'Delete'}</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Please confirm"
        footer={<><button className="btn-outline" onClick={() => setOpen(false)}>Cancel</button>
          <button className="btn-danger" onClick={async () => { await onConfirm(); setOpen(false); }}>{label ?? 'Confirm'}</button></>}>
        <p className="text-sm">{message}</p>
      </Modal>
    </>
  );
}

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);
  useEffect(() => toast.subscribe(setItems), []);
  return (
    <div className="pointer-events-none fixed bottom-20 right-3 z-[60] flex w-[min(24rem,calc(100vw-1.5rem))] flex-col gap-2 md:bottom-4" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={cx('pointer-events-auto flex items-start gap-2 rounded-xl border px-3 py-2 text-sm shadow-lg',
          t.kind === 'error' ? 'border-coral bg-coral-soft' : t.kind === 'success' ? 'border-green bg-green-soft' : 'border-border bg-surface')}>
          <span className="flex-1">{t.text}</span>
          <button onClick={() => toast.dismiss(t.id)} aria-label="Dismiss" className="text-muted"><X size={14} /></button>
        </div>
      ))}
    </div>
  );
}

export function Segmented<T extends string>({ options, value, onChange }: { options: { id: T; label: ReactNode }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-xl border border-border bg-surface p-0.5">
      {options.map((o) => (
        <button key={o.id} onClick={() => onChange(o.id)} aria-pressed={value === o.id}
          className={cx('rounded-lg px-2.5 py-1 text-xs font-medium', value === o.id ? 'bg-primary text-on-primary' : 'text-muted hover:text-text')}>{o.label}</button>
      ))}
    </div>
  );
}
