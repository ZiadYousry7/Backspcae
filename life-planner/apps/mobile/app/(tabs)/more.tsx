import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, accountBalance, formatMoney, toMinor, today, type FinancialAccount, type Row, type Rejection, type SyncLogEntry, type SyncOp, type Transaction } from '@lp/core';
import { useApp, useMutate, useRows } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { useTheme } from '@/lib/theme';
import { Button, Card, Chip, Empty, Input, Screen, Segmented, SyncBadge, T } from '@/components/ui';

type Tab = 'finance' | 'journal' | 'inbox' | 'sync' | 'account';

function Finance() {
  const accounts = useRows<FinancialAccount>('financial_accounts'); const txs = useRows<Transaction>('transactions'); const { create } = useMutate();
  const [acc, setAcc] = useState<string | null>(null); const [amount, setAmount] = useState(''); const [note, setNote] = useState('');
  const [kind, setKind] = useState<'expense' | 'income'>('expense'); const [cat, setCat] = useState<string>('food');
  if (!accounts || !txs) return null;
  const live = accounts.filter((a) => !a.is_archived && !a.deleted_at);
  if (!live.length) return <Empty text="No accounts yet — add accounts in the web app (Finance → Accounts)." />;
  const bal = (a: FinancialAccount) => { try { return formatMoney(accountBalance(a, txs), a.currency); } catch (e) { return (e as Error).message; } };
  const cats: readonly string[] = kind === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
  const save = async () => {
    const a = live.find((x) => x.id === acc); const n = Number(amount.replace(',', '.'));
    if (!a || !Number.isFinite(n) || n <= 0) return Alert.alert('Check the amount', 'Pick an account and enter a positive amount.');
    if (!cats.includes(cat)) return Alert.alert('Category', 'Pick a category.');
    await create('transactions', { account_id: a.id, kind, category: cat, amount_minor: toMinor(n, a.currency), currency: a.currency, occurred_on: today(), note: note.trim() || null });
    setAmount(''); setNote('');
  };
  return <>
    <Card title="Balances (each in its own currency)">{live.map((a) => <View key={a.id} style={{ flexDirection: 'row' }}><T style={{ flex: 1 }}>{a.name}</T><T bold>{bal(a)}</T></View>)}</Card>
    <Card title="Quick transaction">
      <Segmented value={kind} onChange={(k) => { setKind(k); setCat(k === 'expense' ? 'food' : 'salary'); }} options={[{ id: 'expense', label: 'Expense' }, { id: 'income', label: 'Income' }]} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{live.map((a) => <Button key={a.id} small kind={acc === a.id ? 'primary' : 'outline'} label={`${a.name} · ${a.currency}`} onPress={() => setAcc(a.id)} />)}</View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{cats.map((x) => <Button key={x} small kind={cat === x ? 'primary' : 'outline'} label={x.replace(/_/g, ' ')} onPress={() => setCat(x)} />)}</View>
      <Input placeholder="Amount" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} />
      <Input placeholder="Note" value={note} onChangeText={setNote} />
      <Button label="Add" onPress={() => void save()} />
    </Card>
  </>;
}

function Journal() {
  const entries = useRows<Row<'journal_entries'>>('journal_entries'); const { create, update } = useMutate();
  const todays = entries?.find((e) => e.entry_date === today() && !e.deleted_at);
  const [text, setText] = useState<string | null>(null);
  if (!entries) return null;
  const body = text ?? todays?.body ?? '';
  const save = async () => { if (!body.trim()) return; if (todays) await update('journal_entries', todays.id, { body }); else await create('journal_entries', { entry_date: today(), body }); setText(null); };
  return <>
    <Card title={`Today · ${today()}`}><Input multiline value={body} onChangeText={setText} placeholder="Write about your day…" style={{ minHeight: 140, textAlignVertical: 'top' }} />{text !== null ? <Button label="Save entry" onPress={() => void save()} /> : null}</Card>
    {entries.filter((e) => !e.deleted_at && e.entry_date !== today()).sort((a, b) => b.entry_date.localeCompare(a.entry_date)).slice(0, 10).map((e) =>
      <Card key={e.id} title={e.entry_date}><T lines={4}>{e.body}</T></Card>)}
  </>;
}

function Inbox() {
  const list = useRows<Row<'notifications'>>('notifications'); const { update } = useMutate(); const { user } = useApp();
  if (!list) return null;
  const mine = list.filter((n) => n.owner_id === user.id).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 50);
  if (!mine.length) return <Empty text="No notifications." />;
  return <>{mine.map((n) => <Pressable key={n.id} onPress={() => !n.read_at && void update('notifications', n.id, { read_at: new Date().toISOString() })}>
    <Card><T bold={!n.read_at}>{n.title}</T>{n.body ? <T muted size={12}>{n.body}</T> : null}<T muted size={11}>{n.created_at.slice(0, 16).replace('T', ' ')}{n.read_at ? '' : ' · tap to mark read'}</T></Card></Pressable>)}</>;
}

function Sync() {
  const { engine, status, syncNow } = useApp(); const c = useTheme();
  const [data, setData] = useState<{ conflicts: SyncOp[]; rejections: Rejection[]; log: SyncLogEntry[] } | null>(null);
  const load = useCallback(async () => setData({ conflicts: await engine.conflicts(), rejections: await engine.rejections(), log: (await engine.log()).slice(-15).reverse() }), [engine]);
  useEffect(() => { void load(); }, [load, status]);
  const resolve = async (id: string, how: 'keep_server' | 'keep_client') => { await engine.resolve(id, how); await load(); };
  if (!data) return null;
  return <>
    <Card title="Status"><T>{status.online ? 'Online' : 'Offline'} · {status.pending} pending · {status.conflicts} conflicts{status.lastSyncAt ? ` · last sync ${status.lastSyncAt.slice(11, 16)}` : ''}</T>
      {status.lastError ? <T color={c.coral} size={12}>{status.lastError}</T> : null}<Button small label="Sync now" onPress={() => void syncNow()} /></Card>
    <Card title={`Conflicts (${data.conflicts.length})`}>{data.conflicts.length ? data.conflicts.map((op) => <View key={op.op_id} style={{ gap: 6 }}>
      <T bold>{op.entity} · {op.conflict?.fields.join(', ')}</T><T muted size={12}>This record changed on the server while you edited offline. Nothing was overwritten — choose which version to keep.</T>
      <View style={{ flexDirection: 'row', gap: 6 }}><Button small kind="outline" label="Keep server" onPress={() => void resolve(op.op_id, 'keep_server')} /><Button small label="Keep mine" onPress={() => void resolve(op.op_id, 'keep_client')} /></View></View>)
      : <T muted>None</T>}</Card>
    <Card title={`Rejected by server (${data.rejections.length})`}>{data.rejections.length ? data.rejections.map((r) => <T key={r.op_id} size={12}>{r.entity}: {r.message}</T>) : <T muted>None</T>}</Card>
    <Card title="Recent sync history">{data.log.length ? data.log.map((l, i) => <T key={i} muted size={11}>{l.at.slice(11, 19)} · pushed {l.pushed} · pulled {l.pulled}{l.conflicts ? ` · ${l.conflicts} conflict` : ''}{l.rejected ? ` · ${l.rejected} rejected` : ''}{l.error ? ` · ${l.error}` : ''}</T>) : <T muted>No history yet</T>}</Card>
  </>;
}

function Account() {
  const { signOut } = useApp(); const me = useMe();
  const out = async () => {
    const r = await signOut();
    if (r?.blocked) Alert.alert('Unsynced changes', `${r.blocked} change(s) have not reached the server. Signing out deletes them from this device.`, [
      { text: 'Stay signed in', style: 'cancel' }, { text: 'Sign out anyway', style: 'destructive', onPress: () => void signOut(true) }]);
  };
  return <Card title="Account">
    <T>{me.profile?.full_name || me.user.email}</T><T muted size={12}>{me.user.email}</T>
    {me.org ? <View style={{ flexDirection: 'row', gap: 6 }}><Chip label={me.org.name} /><Chip label={(me.role ?? '').replace('_', ' ')} /></View> : null}
    <T muted size={12}>Profile, theme, currency, members and admin settings are managed in the web app. Signing out removes all local data from this device.</T>
    <Button kind="danger" label="Sign out" onPress={() => void out()} />
  </Card>;
}

export default function More() {
  const [tab, setTab] = useState<Tab>('finance');
  return <Screen title="More" right={<SyncBadge />}>
    <Segmented value={tab} onChange={setTab} options={[{ id: 'finance', label: 'Money' }, { id: 'journal', label: 'Journal' }, { id: 'inbox', label: 'Inbox' }, { id: 'sync', label: 'Sync' }, { id: 'account', label: 'Me' }]} />
    {tab === 'finance' ? <Finance /> : tab === 'journal' ? <Journal /> : tab === 'inbox' ? <Inbox /> : tab === 'sync' ? <Sync /> : <Account />}
  </Screen>;
}
