'use client';
import { useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n';

/** Loads an attachment through the authenticated proxy and shows the server-side integrity verdict. */
export function Photo({ id, className = '' }: { id: string; className?: string }) {
  const { t } = useI18n();
  const [src, setSrc] = useState<string | null>(null);
  const [intact, setIntact] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let url: string | null = null;
    fetch(`/api/proxy/attachments/${id}/content`, { credentials: 'same-origin' }).then(async (r) => {
      if (!r.ok) { setFailed(true); return; }
      setIntact(r.headers.get('x-integrity-verified'));
      url = URL.createObjectURL(await r.blob());
      setSrc(url);
    }).catch(() => setFailed(true));
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [id]);
  if (failed) return <div className="rounded bg-slate-100 p-4 text-center text-xs text-slate-500">{t('noData')}</div>;
  if (!src) return <div className={`animate-pulse rounded bg-slate-100 ${className || 'h-48'}`} />;
  return (
    <figure>
      <a href={src} target="_blank" rel="noreferrer"><img src={src} alt={t('photo')} className={`rounded-lg border object-contain ${className || 'max-h-80'}`} /></a>
      <figcaption className={`mt-1 text-xs ${intact === 'true' ? 'text-emerald-700' : 'text-red-700'}`}>{intact === 'true' ? `✓ ${t('photo.verified')}` : `⚠ ${t('photo.tampered')}`}</figcaption>
    </figure>
  );
}
