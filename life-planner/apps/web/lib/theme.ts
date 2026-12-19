'use client';
export type ThemePref = 'light' | 'dark' | 'system';
export function applyTheme(t: ThemePref) {
  try { localStorage.setItem('lp-theme', t); } catch { /* private mode */ }
  const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
}
export const currentTheme = (): ThemePref => {
  try { return (localStorage.getItem('lp-theme') as ThemePref) || 'system'; } catch { return 'system'; }
};
