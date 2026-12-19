'use client';
import type { ReactNode } from 'react';
import { AuthGate } from '@/components/auth-gate';
import { Shell } from '@/components/shell';
import { AppProvider } from '@/lib/app-context';

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGate>
      {(user) => (
        <AppProvider user={user}>
          <Shell>{children}</Shell>
        </AppProvider>
      )}
    </AuthGate>
  );
}
