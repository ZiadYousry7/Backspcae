'use client';
import { useState } from 'react';
import { useFetch } from './DataTable';
import { Map } from './Map';
import { Photo } from './Photo';
import { Badge, Button, ErrorBox, Field, Input, Modal, Select, Textarea, toast, useReasonPrompt } from './ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { useUnitName } from '@/lib/lookups';

/** Detail of a stock / OOS transaction: evidence, risk reasons, sync integrity, corrections, review actions, comments. */
export function TxDetail({ kind, id, onClose, onChanged }: { kind: 'stock' | 'oos'; id: string; onClose: () => void; onChanged: () => void }) {
  const { t, n, fmtDate, fmtNum, err, risk } = useI18n();
  const unitName = useUnitName();
  // Automatic flags are stored as "AUTO: CODE, CODE"; show them as readable reasons. Manual flags are the reviewer's own text.
  const flagText = (r?: string | null) => (r?.startsWith('AUTO: ') ? `${t('flag.auto')} — ${r.slice(6).split(', ').map(risk).join('، ')}` : r ?? '');
  const { can } = useAuth();
  const { data: d, error, reload } = useFetch<any>(`/transactions/${kind}/${id}`);
  const { ask, node } = useReasonPrompt();
  const [corr, setCorr] = useState<{ type: string; qty: string; reason: string } | null>(null);
  const [comment, setComment] = useState('');
  const act = async (fn: () => Promise<unknown>) => {
    try { await fn(); toast(t('saved')); reload(); onChanged(); } catch (e) { toast(err(e), 'err'); }
  };
  return (
    <Modal open wide title={`${kind === 'stock' ? t('nav.stock') : t('nav.oos')} · ${d ? n(d, 'productName') : ''}`} onClose={onClose}>
      {node}
      <ErrorBox error={error} />
      {d && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3 text-sm">
            <div className="flex flex-wrap gap-2"><Badge value={d.status} />{d.offline && <Badge value="PENDING" label={t('offline')} />}{d.flagged && <Badge value="WARNING" label={`${t('flagged')}: ${flagText(d.flagReason)}`} />}{d.riskLevel && <Badge value={d.riskLevel} />}{!d.countsForKpi && <Badge value="REJECTED" label={t('tx.notInKpi')} />}</div>
            <dl className="grid grid-cols-[140px_1fr] gap-x-3 gap-y-1.5">
              <dt className="text-slate-500">{t('coordinator')}</dt><dd>{n(d, 'coordinatorName')} ({d.employeeId})</dd>
              <dt className="text-slate-500">{t('branch')}</dt><dd>{d.branchCode} · {n(d, 'branchName')} — {n(d, 'areaName')}</dd>
              <dt className="text-slate-500">{t('sku')}</dt><dd>{d.skuCode} · {n(d, 'productName')} ({n(d, 'categoryName')})</dd>
              {kind === 'stock' ? (<><dt className="text-slate-500">{t('quantity')}</dt><dd className="num">{fmtNum(d.quantity, 3)} {unitName(d.unitCode)}{d.correctedQuantity !== null && d.correctedQuantity !== undefined && <span className="ms-2 font-semibold text-amber-700">→ {fmtNum(d.correctedQuantity, 3)}</span>}</dd></>)
                : (<><dt className="text-slate-500">{t('oosReason')}</dt><dd>{t(`st.${d.reason}`)}</dd><dt className="text-slate-500">{t('oosType')}</dt><dd>{t(`st.${d.oosType}`)}</dd>{d.notes && (<><dt className="text-slate-500">{t('notes')}</dt><dd>{d.notes}</dd></>)}</>)}
              <dt className="text-slate-500">{t('eventTime')}</dt><dd>{fmtDate(d.eventAt)}</dd>
              <dt className="text-slate-500">{t('receivedAt')}</dt><dd>{fmtDate(d.receivedAt)}</dd>
              <dt className="text-slate-500">{t('distance')}</dt><dd className="num">{d.distanceToBranchM !== null ? Math.round(d.distanceToBranchM) : '—'}</dd><dt className="text-slate-500">{t('accuracy')}</dt><dd className="num">± {d.accuracyM !== null ? Math.round(d.accuracyM) : '—'}</dd>
              {d.sync && (<><dt className="text-slate-500">{t('tx.sync')}</dt><dd>#{d.sync.seq} · {d.sync.integrityOk ? `✓ ${t('tx.integrityOk')}` : `⚠ ${(d.sync.integrityIssues ?? []).map(risk).join('، ')}`}</dd></>)}
              {d.eventHash && (<><dt className="text-slate-500">{t('col.hash')}</dt><dd className="truncate font-mono text-xs" title={d.eventHash}>{d.eventHash}</dd></>)}
            </dl>
            {Array.isArray(d.riskReasons) && d.riskReasons.length > 0 && (
              <div><div className="mb-1 text-xs font-semibold text-slate-500">{t('risk')}</div>
                <ul className="space-y-0.5 text-xs">{d.riskReasons.map((r: any, i: number) => <li key={i}><Badge value={r.level} /> {risk(r)}</li>)}</ul></div>
            )}
            {d.attachment && <Photo id={d.attachment.id} />}
            {d.attachment && <p className="text-xs text-slate-500">{t('photo')}: {fmtDate(d.attachment.capturedAt)} · {t(`cap.${d.attachment.captureSource}`)} · {t(`scan.${d.attachment.scanStatus}`)}</p>}
          </div>
          <div className="space-y-3">
            {d.lat && <Map height={240} markers={[{ id: 'tx', lat: d.lat, lng: d.lng, label: t('coordinator'), color: '#2563eb' }]} fitKey={id} center={[d.lat, d.lng]} zoom={16} />}
            <div className="flex flex-wrap gap-2">
              {can('reviews.manage') && d.status === 'REQUIRES_REVIEW' && (<>
                <Button size="sm" onClick={async () => { const r = await ask(t('review.accept')); if (r) await act(() => api.post(`/transactions/${kind}/${id}/decision`, { decision: 'ACCEPT', note: r })); }}>{t('review.accept')}</Button>
                <Button size="sm" variant="danger" onClick={async () => { const r = await ask(t('review.reject')); if (r) await act(() => api.post(`/transactions/${kind}/${id}/decision`, { decision: 'REJECT', note: r })); }}>{t('review.reject')}</Button>
              </>)}
              {can('reviews.manage') && <Button size="sm" variant="secondary" onClick={async () => { if (d.flagged) return act(() => api.post(`/transactions/${kind}/${id}/flag`, { flagged: false })); const r = await ask(t('review.flag')); if (r) await act(() => api.post(`/transactions/${kind}/${id}/flag`, { flagged: true, reason: r })); }}>{d.flagged ? t('review.unflag') : t('review.flag')}</Button>}
              {can('stock.correct') && d.status === 'ACCEPTED' && <Button size="sm" variant="secondary" onClick={() => setCorr({ type: kind === 'stock' ? 'QUANTITY_CORRECTION' : 'INVALIDATE', qty: '', reason: '' })}>{t('review.correct')}</Button>}
            </div>
            {d.corrections?.length > 0 && (
              <div><div className="mb-1 text-xs font-semibold text-slate-500">{t('review.correct')}</div>
                <ul className="space-y-1 text-xs">{d.corrections.map((c: any) => <li key={c.id} className="rounded bg-amber-50 p-2">{c.correctionType} · {JSON.stringify(c.previousValues)} → {JSON.stringify(c.correctedValues)}<br /><span className="text-slate-600">{c.reason} — {c.createdByName}, {fmtDate(c.createdAt)}</span></li>)}</ul></div>
            )}
            <div>
              <div className="mb-1 text-xs font-semibold text-slate-500">{t('review.comment')}</div>
              <ul className="mb-2 space-y-1 text-xs">{(d.comments ?? []).map((c: any) => <li key={c.id} className="rounded bg-slate-50 p-2"><b>{n(c, 'authorName')}</b> · {fmtDate(c.createdAt)}<br />{c.body}</li>)}</ul>
              {can('comments.create') && <div className="flex gap-2"><Input value={comment} onChange={(e) => setComment(e.target.value)} /><Button size="sm" disabled={!comment.trim()} onClick={() => act(async () => { await api.post('/comments', { entityType: kind, entityId: id, body: comment }); setComment(''); })}>+</Button></div>}
            </div>
          </div>
        </div>
      )}
      {corr && (
        <Modal open title={t('review.correct')} onClose={() => setCorr(null)} footer={<>
          <Button variant="secondary" onClick={() => setCorr(null)}>{t('cancel')}</Button>
          <Button disabled={corr.reason.trim().length < 5 || (corr.type === 'QUANTITY_CORRECTION' && corr.qty === '')} onClick={() => act(async () => {
            await api.post(`/transactions/${kind}/${id}/corrections`, { correctionType: corr.type, reason: corr.reason, ...(corr.type === 'QUANTITY_CORRECTION' ? { quantity: Number(corr.qty) } : {}) }); setCorr(null);
          })}>{t('save')}</Button></>}>
          <div className="space-y-3">
            <p className="text-xs text-slate-500">The original record is never modified; the correction is stored separately with your name and reason (audited).</p>
            <Field label={t('actions')}><Select value={corr.type} onChange={(e) => setCorr({ ...corr, type: e.target.value })} options={[...(kind === 'stock' ? [{ value: 'QUANTITY_CORRECTION', label: t('review.correct') }] : []), { value: 'INVALIDATE', label: t('review.invalidate') }]} /></Field>
            {corr.type === 'QUANTITY_CORRECTION' && <Field label={t('quantity')}><Input type="number" min={0} step="any" value={corr.qty} onChange={(e) => setCorr({ ...corr, qty: e.target.value })} /></Field>}
            <Field label={t('reason')} hint="≥ 5"><Textarea value={corr.reason} onChange={(e) => setCorr({ ...corr, reason: e.target.value })} /></Field>
          </div>
        </Modal>
      )}
    </Modal>
  );
}
