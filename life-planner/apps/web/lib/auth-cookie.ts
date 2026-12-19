'use client';
import type { User } from '@supabase/supabase-js';

/**
 * Offline fallback: reads the user from the Supabase auth cookie without a network round-trip
 * (supabase-js may fail to refresh an expired token while offline). Data access is still
 * enforced by the server once back online.
 */
export function userFromCookie(): User | null {
  try {
    const parts = document.cookie.split(';').map((c) => c.trim().split('='));
    const chunks = parts.filter(([k]) => /^sb-.+-auth-token(\.\d+)?$/.test(k ?? ''))
      .sort(([a], [b]) => (a ?? '').localeCompare(b ?? '', undefined, { numeric: true }))
      .map(([, ...v]) => decodeURIComponent(v.join('=')));
    if (!chunks.length) return null;
    let raw = chunks.join('');
    if (raw.startsWith('base64-')) {
      const b = raw.slice(7).replace(/-/g, '+').replace(/_/g, '/');
      raw = new TextDecoder().decode(Uint8Array.from(atob(b + '='.repeat((4 - (b.length % 4)) % 4)), (c) => c.charCodeAt(0)));
    }
    const s = JSON.parse(raw) as { user?: User };
    return s.user?.id ? s.user : null;
  } catch { return null; }
}
