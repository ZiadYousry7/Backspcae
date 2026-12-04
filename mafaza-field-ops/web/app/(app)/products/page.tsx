'use client';
import { useState } from 'react';
import { DataTable, Pager, useFetch, usePaged } from '@/components/DataTable';
import { ImportModal } from '@/components/ImportModal';
import { Badge, Button, Card, ErrorBox, Field, Input, Modal, PageHeader, Select, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { invalidateLookups, LK, useLookup } from '@/lib/lookups';

type Tab = 'products' | 'categories' | 'units';
export default function Products() {
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>('products');
  return (
    <div>
      <PageHeader title={t('nav.products')} />
      <div className="mb-3 flex gap-1 border-b">
        {(['products', 'categories', 'units'] as Tab[]).map((k) => <button key={k} onClick={() => setTab(k)} className={`-mb-px border-b-2 px-3 py-2 text-sm ${tab === k ? 'border-brand-600 font-semibold text-brand-700' : 'border-transparent text-slate-600'}`}>{t(`products.tab.${k}`)}</button>)}
      </div>
      {tab === 'products' ? <ProductList /> : tab === 'categories' ? <Categories /> : <Units />}
    </div>
  );
}

function ProductList() {
  const { t, n, err } = useI18n();
  const { can } = useAuth();
  const cats = useLookup<any>(LK.categories);
  const p = usePaged<any>('/products');
  const f = p.filters as Record<string, string>;
  const [edit, setEdit] = useState<any | null>(null);
  const [importing, setImporting] = useState(false);
  const status = (path: string, s: string) => api.post(path, { status: s }).then(() => { toast(t('saved')); p.reload(); invalidateLookups(); }).catch((e) => toast(err(e), 'err'));
  return (
    <>
      <Card className="mb-3"><div className="flex flex-wrap items-end gap-2">
        <div className="min-w-56 flex-1"><Input placeholder={t('search')} value={f.search ?? ''} onChange={(e) => p.setFilter('search', e.target.value)} /></div>
        <Select value={f.categoryId ?? ''} onChange={(e) => p.setFilter('categoryId', e.target.value)} placeholder={`${t('category')}: ${t('all')}`} options={cats.map((c) => ({ value: c.id, label: n(c) }))} />
        <Select value={f.status ?? ''} onChange={(e) => p.setFilter('status', e.target.value)} placeholder={`${t('status')}: ${t('all')}`} options={['ACTIVE', 'INACTIVE'].map((x) => ({ value: x, label: t(`st.${x}`) }))} />
        {can('products.manage') && <><Button variant="secondary" onClick={() => setImporting(true)}>{t('import.title')}</Button><Button onClick={() => setEdit({ status: 'ACTIVE', skus: [{ skuCode: '', unitCode: 'PCS', packSize: 1, status: 'ACTIVE' }] })}>{t('products.new')}</Button></>}
      </div></Card>
      <p.ErrorView />
      <DataTable rows={p.rows} loading={p.loading} onRowClick={(r) => can('products.manage') && setEdit(r)} columns={[
        { key: 'c', header: t('product'), render: (r: any) => <span><b className="num">{r.code}</b> · {n(r)}<br /><span className="text-xs text-slate-500">{r.brand ?? ''}</span></span> },
        { key: 'cat', header: t('category'), render: (r: any) => n(r, 'categoryName') },
        { key: 's', header: t('sku'), render: (r: any) => <ul className="space-y-0.5 text-xs">{(r.skus ?? []).map((s: any) => <li key={s.id} className="flex items-center gap-1">
          <span className="num">{s.skuCode}</span><span className="text-slate-500">{s.unitCode} · {s.barcode ?? '—'}</span><Badge value={s.status} />
          {can('products.manage') && <button className="text-brand-700 hover:underline" onClick={(e) => { e.stopPropagation(); status(`/skus/${s.id}/status`, s.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'); }}>{s.status === 'ACTIVE' ? t('products.deactivate') : t('products.activate')}</button>}</li>)}</ul> },
        { key: 'st', header: t('status'), render: (r: any) => <span className="flex items-center gap-1"><Badge value={r.status} />
          {can('products.manage') && <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); status(`/products/${r.id}/status`, r.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'); }}>{r.status === 'ACTIVE' ? t('products.deactivate') : t('products.activate')}</Button>}</span> },
      ]} />
      <Pager meta={p.meta} onPage={p.setPage} />
      {edit && <ProductEditor initial={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); p.reload(); invalidateLookups(); }} />}
      {importing && <ImportModal base="/products" name="products" onClose={() => setImporting(false)} onDone={() => { setImporting(false); p.reload(); invalidateLookups(); }} />}
    </>
  );
}

function ProductEditor({ initial, onClose, onSaved }: { initial: any; onClose: () => void; onSaved: () => void }) {
  const { t, n, err } = useI18n();
  const cats = useLookup<any>(LK.categories), units = useLookup<any>(LK.units);
  const [d, setD] = useState<any>({ ...initial, skus: (initial.skus ?? []).map((s: any) => ({ ...s })) });
  const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null);
  const setSku = (i: number, k: string, v: unknown) => setD((x: any) => ({ ...x, skus: x.skus.map((s: any, j: number) => (j === i ? { ...s, [k]: v } : s)) }));
  const save = async () => {
    setBusy(true); setError(null);
    const body = { code: d.code, nameAr: d.nameAr, nameEn: d.nameEn, categoryId: d.categoryId, brand: d.brand || undefined, imageUrl: d.imageUrl || undefined, status: d.status,
      skus: d.skus.filter((s: any) => s.skuCode).map((s: any) => ({ id: s.id, skuCode: s.skuCode, barcode: s.barcode || undefined, unitCode: s.unitCode, packSize: s.packSize === '' || s.packSize === undefined ? undefined : Number(s.packSize), status: s.status })) };
    try { initial.id ? await api.patch(`/products/${initial.id}`, body) : await api.post('/products', body); toast(t('saved')); onSaved(); }
    catch (e) { setError(e); toast(err(e), 'err'); } finally { setBusy(false); }
  };
  return (
    <Modal open wide title={initial.id ? `${t('edit')} · ${initial.code}` : t('products.new')} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>{t('cancel')}</Button><Button busy={busy} disabled={!d.code || !d.nameAr || !d.nameEn || !d.categoryId} onClick={save}>{t('save')}</Button></>}>
      <ErrorBox error={error} />
      <div className="grid gap-2 md:grid-cols-3">
        <Field label={t('code')}><Input dir="ltr" value={d.code ?? ''} onChange={(e) => setD({ ...d, code: e.target.value.toUpperCase() })} /></Field>
        <Field label={t('nameAr')}><Input value={d.nameAr ?? ''} onChange={(e) => setD({ ...d, nameAr: e.target.value })} /></Field>
        <Field label={t('nameEn')}><Input dir="ltr" value={d.nameEn ?? ''} onChange={(e) => setD({ ...d, nameEn: e.target.value })} /></Field>
        <Field label={t('category')}><Select value={d.categoryId ?? ''} onChange={(e) => setD({ ...d, categoryId: e.target.value })} placeholder="—" options={cats.filter((c) => c.status === 'ACTIVE').map((c) => ({ value: c.id, label: n(c) }))} /></Field>
        <Field label={t('brand')}><Input value={d.brand ?? ''} onChange={(e) => setD({ ...d, brand: e.target.value })} /></Field>
        <Field label={t('status')}><Select value={d.status} onChange={(e) => setD({ ...d, status: e.target.value })} options={['ACTIVE', 'INACTIVE'].map((x) => ({ value: x, label: t(`st.${x}`) }))} /></Field>
      </div>
      <h4 className="mb-1 mt-4 text-sm font-semibold">{t('sku')}</h4>
      <div className="space-y-2">{d.skus.map((s: any, i: number) => <div key={s.id ?? i} className="grid items-end gap-2 rounded border p-2 md:grid-cols-6">
        <Field label={t('sku')}><Input dir="ltr" value={s.skuCode ?? ''} onChange={(e) => setSku(i, 'skuCode', e.target.value.toUpperCase())} /></Field>
        <Field label={t('products.barcode')}><Input dir="ltr" value={s.barcode ?? ''} onChange={(e) => setSku(i, 'barcode', e.target.value)} /></Field>
        <Field label={t('unit')}><Select value={s.unitCode} onChange={(e) => setSku(i, 'unitCode', e.target.value)} options={units.filter((u) => u.active).map((u) => ({ value: u.code, label: `${u.code} · ${n(u)}` }))} /></Field>
        <Field label={t('products.pack')}><Input type="number" min={0} step="any" value={s.packSize ?? ''} onChange={(e) => setSku(i, 'packSize', e.target.value)} /></Field>
        <Field label={t('status')}><Select value={s.status ?? 'ACTIVE'} onChange={(e) => setSku(i, 'status', e.target.value)} options={['ACTIVE', 'INACTIVE'].map((x) => ({ value: x, label: t(`st.${x}`) }))} /></Field>
        {!s.id ? <Button variant="ghost" onClick={() => setD((x: any) => ({ ...x, skus: x.skus.filter((_: any, j: number) => j !== i) }))}>✕</Button> : <span className="text-xs text-slate-400">{t('products.skuKept')}</span>}
      </div>)}</div>
      <Button className="mt-2" size="sm" variant="secondary" onClick={() => setD((x: any) => ({ ...x, skus: [...x.skus, { skuCode: '', unitCode: 'PCS', packSize: 1, status: 'ACTIVE' }] }))}>+ {t('products.addSku')}</Button>
    </Modal>
  );
}

function Categories() {
  const { t, n, err } = useI18n();
  const { can } = useAuth();
  const { data, reload, error } = useFetch<any[]>('/categories');
  const [d, setD] = useState<any | null>(null);
  const save = () => (d.id ? api.patch(`/categories/${d.id}`, strip(d)) : api.post('/categories', strip(d))).then(() => { toast(t('saved')); setD(null); reload(); invalidateLookups(); }).catch((e) => toast(err(e), 'err'));
  const strip = (x: any) => ({ code: x.code, nameAr: x.nameAr, nameEn: x.nameEn || undefined, parentId: x.parentId || undefined, status: x.status });
  return (
    <>
      <ErrorBox error={error} />
      {can('products.manage') && <div className="mb-2"><Button onClick={() => setD({ status: 'ACTIVE' })}>{t('create')}</Button></div>}
      <DataTable rows={data ?? []} onRowClick={(r) => can('products.manage') && setD({ ...r })} columns={[
        { key: 'c', header: t('code'), render: (r: any) => <b className="num">{r.code}</b> }, { key: 'n', header: t('category'), render: (r: any) => n(r) },
        { key: 'p', header: t('products.parent'), render: (r: any) => n((data ?? []).find((x) => x.id === r.parentId)) || '—' },
        { key: 'k', header: t('products.count'), render: (r: any) => <span className="num">{r.productCount}</span> }, { key: 's', header: t('status'), render: (r: any) => <Badge value={r.status} /> },
        { key: 'a', header: '', render: (r: any) => can('products.manage') && <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); if (confirm(t('confirm'))) api.del(`/categories/${r.id}`).then(() => { toast(t('saved')); reload(); invalidateLookups(); }).catch((x) => toast(err(x), 'err')); }}>{t('delete')}</Button> },
      ]} />
      {d && <Modal open title={d.id ? t('edit') : t('create')} onClose={() => setD(null)} footer={<><Button variant="secondary" onClick={() => setD(null)}>{t('cancel')}</Button><Button disabled={!d.code || !d.nameAr} onClick={save}>{t('save')}</Button></>}>
        <div className="grid gap-2 md:grid-cols-2">
          <Field label={t('code')}><Input dir="ltr" value={d.code ?? ''} onChange={(e) => setD({ ...d, code: e.target.value.toUpperCase() })} /></Field>
          <Field label={t('status')}><Select value={d.status} onChange={(e) => setD({ ...d, status: e.target.value })} options={['ACTIVE', 'INACTIVE'].map((x) => ({ value: x, label: t(`st.${x}`) }))} /></Field>
          <Field label={t('nameAr')}><Input value={d.nameAr ?? ''} onChange={(e) => setD({ ...d, nameAr: e.target.value })} /></Field>
          <Field label={t('nameEn')}><Input dir="ltr" value={d.nameEn ?? ''} onChange={(e) => setD({ ...d, nameEn: e.target.value })} /></Field>
          <Field label={t('products.parent')}><Select value={d.parentId ?? ''} onChange={(e) => setD({ ...d, parentId: e.target.value })} placeholder="—" options={(data ?? []).filter((c) => c.id !== d.id).map((c) => ({ value: c.id, label: n(c) }))} /></Field>
        </div>
      </Modal>}
    </>
  );
}

function Units() {
  const { t, n, err } = useI18n();
  const { can } = useAuth();
  const { data, reload, error } = useFetch<any[]>('/units');
  const [d, setD] = useState<any | null>(null);
  const save = () => api.post('/units', { code: d.code, nameAr: d.nameAr, nameEn: d.nameEn, allowsDecimal: !!d.allowsDecimal, active: d.active !== false }).then(() => { toast(t('saved')); setD(null); reload(); invalidateLookups(); }).catch((e) => toast(err(e), 'err'));
  return (
    <>
      <ErrorBox error={error} />
      {can('products.manage') && <div className="mb-2"><Button onClick={() => setD({ active: true })}>{t('create')}</Button></div>}
      <DataTable rows={(data ?? []).map((u) => ({ id: u.code, ...u }))} onRowClick={(r) => can('products.manage') && setD({ ...r, existing: true })} columns={[
        { key: 'c', header: t('code'), render: (r: any) => <b className="num">{r.code}</b> }, { key: 'n', header: t('unit'), render: (r: any) => n(r) },
        { key: 'd', header: t('products.decimal'), render: (r: any) => (r.allowsDecimal ? t('yes') : t('no')) }, { key: 'a', header: t('status'), render: (r: any) => <Badge value={r.active ? 'ACTIVE' : 'INACTIVE'} /> },
      ]} />
      {d && <Modal open title={d.existing ? `${t('edit')} · ${d.code}` : t('create')} onClose={() => setD(null)} footer={<><Button variant="secondary" onClick={() => setD(null)}>{t('cancel')}</Button><Button disabled={!d.code || !d.nameAr || !d.nameEn} onClick={save}>{t('save')}</Button></>}>
        <div className="grid gap-2 md:grid-cols-2">
          <Field label={t('code')}><Input dir="ltr" disabled={d.existing} value={d.code ?? ''} onChange={(e) => setD({ ...d, code: e.target.value.toUpperCase() })} /></Field>
          <Field label={t('nameAr')}><Input value={d.nameAr ?? ''} onChange={(e) => setD({ ...d, nameAr: e.target.value })} /></Field>
          <Field label={t('nameEn')}><Input dir="ltr" value={d.nameEn ?? ''} onChange={(e) => setD({ ...d, nameEn: e.target.value })} /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!d.allowsDecimal} onChange={(e) => setD({ ...d, allowsDecimal: e.target.checked })} />{t('products.decimal')}</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={d.active !== false} onChange={(e) => setD({ ...d, active: e.target.checked })} />{t('st.ACTIVE')}</label>
        </div>
      </Modal>}
    </>
  );
}
