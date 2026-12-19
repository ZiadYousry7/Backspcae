'use client';
import { useEffect, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase/client';
import { userFromCookie } from '@/lib/auth-cookie';
import { envReady } from '@/lib/env';
import { Spinner } from './ui';

export function AuthGate({ children }: { children: (user: User) => ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);

  useEffect(() => {
    if (!envReady) return;
    let alive = true;
    const sb = supabase();
    void sb.auth.getSession().then(({ data }) => {
      if (!alive) return;
      const u = data.session?.user ?? (navigator.onLine ? null : userFromCookie());
      setUser(u);
      if (!u) window.location.replace(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
    });
    const { data: sub } = sb.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') window.location.replace('/login');
      else if (session?.user) setUser((cur) => (cur?.id === session.user.id ? cur : session.user));
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []);

  if (!envReady) return <div className="p-8 text-sm">Missing NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY. See apps/web/.env.example.</div>;
  if (!user) return <Spinner label="Opening your planner…" />;
  return <>{children(user)}</>;
}
