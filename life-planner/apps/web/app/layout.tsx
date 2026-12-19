import type { Metadata, Viewport } from 'next';
import { Toaster } from '@/components/ui';
import { ServiceWorker } from '@/components/service-worker';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Life Planner', template: '%s · Life Planner' },
  description: 'Personal life, work and NPD management — offline-first.',
  applicationName: 'Life Planner',
  appleWebApp: { capable: true, title: 'Life Planner', statusBarStyle: 'default' },
  icons: { icon: '/icon.svg', apple: '/icon.svg' },
};
export const viewport: Viewport = {
  themeColor: [{ media: '(prefers-color-scheme: light)', color: '#FBF7EF' }, { media: '(prefers-color-scheme: dark)', color: '#121726' }],
  width: 'device-width', initialScale: 1, viewportFit: 'cover',
};

// Applies the saved theme before paint (non-sensitive UI preference).
const themeBoot = `try{var t=localStorage.getItem('lp-theme')||'system';var d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d)}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeBoot }} /></head>
      <body className="min-h-dvh">
        {children}
        <Toaster />
        <ServiceWorker />
      </body>
    </html>
  );
}
