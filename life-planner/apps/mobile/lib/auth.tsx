import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { envReady } from './env';
import { supabase } from './supabase';

const Ctx = createContext<{ session: Session | null | undefined; refresh: () => void }>({ session: undefined, refresh: () => undefined });
export const useSession = () => useContext(Ctx);

/** Session from the secure keychain. Offline start works: the stored session is used without a network call. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(envReady ? undefined : null);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!envReady) return;
    void supabase().auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase().auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, [n]);
  return <Ctx.Provider value={{ session, refresh: () => setN((x) => x + 1) }}>{children}</Ctx.Provider>;
}

export function passwordProblems(pw: string) {
  const p: string[] = [];
  if (pw.length < 8) p.push('at least 8 characters');
  if (!/[a-z]/.test(pw)) p.push('a lowercase letter');
  if (!/[A-Z]/.test(pw)) p.push('an uppercase letter');
  if (!/\d/.test(pw)) p.push('a digit');
  return p;
}
