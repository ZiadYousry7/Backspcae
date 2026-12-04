'use client';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api';

export interface Me {
  id: string; username: string; fullNameAr: string; fullNameEn: string | null; userType: string; employeeId: string;
  roles: string[]; permissions: string[]; areas: { id: string; code: string; nameAr: string; nameEn: string; role: string }[];
}
const Ctx = createContext<{ me: Me | null; loading: boolean; can: (...p: string[]) => boolean; reload: () => void; logout: () => Promise<void> }>(null!);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const reload = useCallback(() => {
    setLoading(true);
    api.get<Me>('/auth/me').then(setMe).catch(() => setMe(null)).finally(() => setLoading(false));
  }, []);
  useEffect(reload, [reload]);
  const can = useCallback((...p: string[]) => !!me && p.every((x) => me.permissions.includes(x)), [me]);
  const logout = async () => {
    await fetch('/api/auth/logout', { method: 'POST', headers: { 'X-Requested-With': 'mafaza-web' } });
    window.location.href = '/login';
  };
  return <Ctx.Provider value={{ me, loading, can, reload, logout }}>{children}</Ctx.Provider>;
}
export const useAuth = () => useContext(Ctx);
