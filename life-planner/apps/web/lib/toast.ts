'use client';
export type ToastKind = 'success' | 'error' | 'info';
export interface ToastItem { id: number; kind: ToastKind; text: string }
type L = (items: ToastItem[]) => void;
let items: ToastItem[] = [];
let n = 0;
const listeners = new Set<L>();
const emit = () => { for (const l of listeners) l(items); };
function push(kind: ToastKind, text: string) {
  const id = ++n;
  items = [...items, { id, kind, text }].slice(-4);
  emit();
  setTimeout(() => { items = items.filter((x) => x.id !== id); emit(); }, kind === 'error' ? 7000 : 3500);
}
export const toast = {
  success: (t: string) => push('success', t),
  error: (t: string) => push('error', t),
  info: (t: string) => push('info', t),
  subscribe: (l: L) => { listeners.add(l); l(items); return () => { listeners.delete(l); }; },
  dismiss: (id: number) => { items = items.filter((x) => x.id !== id); emit(); },
};
