import Link from 'next/link';
export const metadata = { title: 'Offline' };
export default function OfflinePage() {
  return (
    <div className="flex min-h-dvh items-center justify-center p-6 text-center">
      <div className="card max-w-sm">
        <h1 className="h2">You are offline</h1>
        <p className="muted mt-2">This screen has not been opened on this device yet. Screens you have visited work offline, and your changes sync automatically when you reconnect.</p>
        <Link href="/" className="btn-primary mt-4">Open dashboard</Link>
      </div>
    </div>
  );
}
