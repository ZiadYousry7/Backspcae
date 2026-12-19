import type { ReactNode } from 'react';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-center gap-2 text-lg font-semibold"><img src="/icon.svg" alt="" className="h-8 w-8" /> Life Planner</div>
        <div className="card p-6">{children}</div>
      </div>
    </div>
  );
}
