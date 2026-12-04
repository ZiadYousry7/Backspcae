import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { I18nProvider, Lang } from '@/lib/i18n';
import './globals.css';

export const metadata: Metadata = { title: 'Mafaza Field Operations', description: 'Supervisor & Management Portal', robots: { index: false, follow: false } };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang: Lang = (await cookies()).get('lang')?.value === 'en' ? 'en' : 'ar';
  return (
    <html lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <body><I18nProvider lang={lang}>{children}</I18nProvider></body>
    </html>
  );
}
