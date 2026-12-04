'use client';

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public messageAr?: string, public details?: unknown) { super(message); }
}
export interface Meta { total: number; page: number; pageSize: number }

async function req<T>(method: string, path: string, body?: unknown, raw = false): Promise<{ data: T; meta?: Meta }> {
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  const r = await fetch(`/api/proxy${path}`, {
    method, credentials: 'same-origin', cache: 'no-store',
    headers: { 'X-Requested-With': 'mafaza-web', ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}) },
    body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
  });
  if (r.status === 401 && typeof window !== 'undefined' && !path.startsWith('/auth/me')) {
    window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
  }
  if (raw && r.ok) return { data: (await r.blob()) as T };
  const j = await r.json().catch(() => null);
  if (!r.ok || !j?.success) {
    const e = j?.error ?? {};
    if (e.code === 'PASSWORD_CHANGE_REQUIRED' && typeof window !== 'undefined' && window.location.pathname !== '/account') {
      window.location.href = '/account?mustChange=1';
    }
    throw new ApiError(r.status, e.code ?? 'INTERNAL', e.message ?? `HTTP ${r.status}`, e.messageAr, e.details);
  }
  return { data: j.data as T, meta: j.meta };
}

export const api = {
  get: <T,>(p: string) => req<T>('GET', p).then((x) => x.data),
  page: <T,>(p: string) => req<T[]>('GET', p) as Promise<{ data: T[]; meta?: Meta }>,
  post: <T,>(p: string, b?: unknown) => req<T>('POST', p, b ?? {}).then((x) => x.data),
  put: <T,>(p: string, b?: unknown) => req<T>('PUT', p, b ?? {}).then((x) => x.data),
  patch: <T,>(p: string, b?: unknown) => req<T>('PATCH', p, b ?? {}).then((x) => x.data),
  del: <T,>(p: string) => req<T>('DELETE', p).then((x) => x.data),
  blob: (p: string) => req<Blob>('GET', p, undefined, true).then((x) => x.data),
};

export function qs(o: Record<string, unknown>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
}

/** Downloads a server-generated export (Excel / CSV / PDF) through the authenticated proxy. */
export async function download(path: string, filename: string) {
  const blob = await api.blob(path);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
