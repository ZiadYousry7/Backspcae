'use client';
import { useMemo, useState } from 'react';
import { format, subMonths } from 'date-fns';
import { Plus } from 'lucide-react';
import {
  ACCOUNT_KINDS, CURRENCIES, EXPENSE_CATEGORIES, INCOME_CATEGORIES, accountBalance, accountSchema, budgetSchema, budgetUtilization, convert,
  formatMoney, fromMinor, monthSummary, monthlyTrend, savingsGoalSchema, savingsProgress, spendingByCategory, today, transactionSchema,
  type Budget, type FinancialAccount, type Row, type SavingsGoal, type Transaction,
} from '@lp/core';
import { useRows } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { fmtDate, label, money } from '@/lib/format';
import { exportCsv, exportPdf, table } from '@/lib/reports';
import { BarsChart, DonutChart } from '@/components/charts';
import { CrudModal } from '@/components/crud';
import { opts, type FieldSpec } from '@/components/form';
import { Badge, Card, Empty, PageHeader, Progress, Spinner, Stat, Tabs } from '@/components/ui';

type Rate = Row<'exchange_rates'>;
type Tab = 'overview' | 'transactions' | 'accounts' | 'budgets' | 'savings' | 'rates';

export default function FinancePage() {
  const accounts = useRows<FinancialAccount>('financial_accounts');
  const txns = useRows<Transaction>('transactions');
  const budgets = useRows<Budget>('budgets');
  const goals = useRows<SavingsGoal>('savings_goals');
  const rates = useRows<Rate>('exchange_rates');
  const { settings } = useMe();
  const base = settings?.base_currency ?? 'EGP';
  const [tab, setTab] = useState<Tab>('overview');
  const [month, setMonth] = useState(today().slice(0, 7));
  const [cur, setCur] = useState<string | null>(null);
  const [filter, setFilter] = useState({ account: '', kind: '', category: '' });
  const [modal, setModal] = useState<{ kind: 'txn' | 'acc' | 'budget' | 'goal' | 'rate'; value: { id: string } | 'new' } | null>(null);

  const accs = useMemo(() => (accounts ?? []).filter((a) => !a.is_archived), [accounts]);
  const balances = useMemo(() => accs.map((a) => { try { return { a, bal: accountBalance(a, txns ?? []), err: null }; } catch (e) { return { a, bal: 0, err: (e as Error).message }; } }), [accs, txns]);
  const summary = useMemo(() => monthSummary(txns ?? [], `${month}-01`), [txns, month]);
  const currencies = [...new Set([...accs.map((a) => a.currency), ...summary.map((s) => s.currency)])];
  const c = cur ?? (currencies.includes(base) ? base : currencies[0] ?? base);
  const months = Array.from({ length: 6 }, (_, i) => format(subMonths(new Date(`${month}-01T00:00:00`), 5 - i), 'yyyy-MM-01'));
  const trend = monthlyTrend(txns ?? [], months, c).map((m) => ({ ...m, income: fromMinor(m.income, c), expenses: fromMinor(m.expenses, c) }));
  const cats = spendingByCategory(txns ?? [], `${month}-01`, c);
  const budgetUse = budgetUtilization(budgets ?? [], txns ?? [], `${month}-01`);
  const rateList = (rates ?? []).map((r) => ({ base: r.base, quote: r.quote, rate: Number(r.rate) }));
  const netWorth = useMemo(() => {
    const byCur: Record<string, number> = {};
    for (const b of balances) byCur[b.a.currency] = (byCur[b.a.currency] ?? 0) + b.bal;
    let total = 0; const missing: string[] = [];
    for (const [k, v] of Object.entries(byCur)) { try { total += convert({ amount_minor: v, currency: k }, base, rateList).amount_minor; } catch { missing.push(k); } }
    return { byCur, total, missing };
  }, [balances, base, rateList]);

  if (!accounts || !txns || !budgets || !goals) return <Spinner />;
  const accName = (id: string | null) => accounts.find((a) => a.id === id)?.name ?? '—';
  const list = txns.filter((t) => t.occurred_on.startsWith(month) && (!filter.account || t.account_id === filter.account || t.transfer_account_id === filter.account)
    && (!filter.kind || t.kind === filter.kind) && (!filter.category || t.category === filter.category)).sort((a, b) => b.occurred_on.localeCompare(a.occurred_on));
  const txTable = table(`Transactions ${month}`, list, [{ header: 'Date', value: (t) => t.occurred_on }, { header: 'Type', value: (t) => t.kind }, { header: 'Category', value: (t) => label(t.category) },
    { header: 'Account', value: (t) => accName(t.account_id) }, { header: 'To account', value: (t) => (t.transfer_account_id ? accName(t.transfer_account_id) : '') },
    { header: 'Amount', value: (t) => fromMinor(t.amount_minor, t.currency) }, { header: 'Currency', value: (t) => t.currency }, { header: 'Note', value: (t) => t.note }]);

  const txFields: FieldSpec[] = [
    { name: 'kind', label: 'Type', type: 'select', required: true, options: opts(['expense', 'income', 'transfer']) },
    { name: 'account_id', label: 'Account', type: 'select', required: true, options: accs.map((a) => ({ value: a.id, label: `${a.name} (${a.currency})` })) },
    { name: 'category', label: 'Category', type: 'select', required: true, showIf: (v) => v.kind !== 'transfer', options: opts([...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES]) },
    { name: 'amount_minor', label: 'Amount', type: 'money', required: true, currency: undefined, currencyField: 'currency' },
    { name: 'occurred_on', label: 'Date', type: 'date', required: true },
    { name: 'transfer_account_id', label: 'To account', type: 'select', showIf: (v) => v.kind === 'transfer', options: accs.map((a) => ({ value: a.id, label: `${a.name} (${a.currency})` })) },
    { name: 'transfer_amount_minor', label: 'Amount received (target currency)', type: 'money', showIf: (v) => v.kind === 'transfer' && accs.find((a) => a.id === v.transfer_account_id)?.currency !== accs.find((a) => a.id === v.account_id)?.currency,
      currencyField: 'transfer_currency', hint: 'Required when currencies differ — no automatic conversion', clearWhenHidden: true },
    { name: 'savings_goal_id', label: 'Savings goal', type: 'select', options: goals.map((g) => ({ value: g.id, label: `${g.name} (${g.currency})` })) },
    { name: 'note', label: 'Note', type: 'text', span: 2 },
  ];
  const withCurrency = (v: Record<string, unknown>) => ({ ...v, currency: accs.find((a) => a.id === v.account_id)?.currency ?? base, transfer_currency: accs.find((a) => a.id === v.transfer_account_id)?.currency ?? base });
  const tabs: { id: Tab; label: string }[] = [{ id: 'overview', label: 'Overview' }, { id: 'transactions', label: 'Transactions' }, { id: 'accounts', label: 'Accounts' }, { id: 'budgets', label: 'Budgets' }, { id: 'savings', label: 'Savings' }, { id: 'rates', label: 'Exchange rates' }];
  const fmt = (v: number) => formatMoney(Math.round(v * 100), c).replace(/\.00$/, '');

  return (
    <div>
      <PageHeader title="Personal Finance" subtitle="Private to you. Currencies are never mixed — totals across currencies need an explicit exchange rate."
        actions={<><input type="month" className="input w-40" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} aria-label="Month" />
          {currencies.length > 1 && <select className="input w-24" value={c} onChange={(e) => setCur(e.target.value)} aria-label="Currency">{currencies.map((x) => <option key={x}>{x}</option>)}</select>}
          <button className="btn-primary" disabled={!accs.length} title={!accs.length ? 'Add an account first' : ''} onClick={() => setModal({ kind: 'txn', value: 'new' })}><Plus size={14} /> Transaction</button></>} />
      <Tabs tabs={tabs} value={tab} onChange={setTab} className="mb-4" />
      {tab === 'overview' && (!accs.length ? <Empty title="Add your first account" hint="Cash, bank, card, wallet, savings or investment — each in its own currency." action={<button className="btn-primary" onClick={() => { setTab('accounts'); setModal({ kind: 'acc', value: 'new' }); }}>Add account</button>} /> : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {(summary.find((s) => s.currency === c) ? [summary.find((s) => s.currency === c)!] : [{ currency: c, income: 0, expenses: 0, net: 0, savingsRate: 0 }]).flatMap((s) => [
              <Stat key="i" label={`Income · ${s.currency}`} value={money(s.income, s.currency)} tone="green" />, <Stat key="e" label="Expenses" value={money(s.expenses, s.currency)} tone="coral" />,
              <Stat key="n" label="Net savings" value={money(s.net, s.currency)} tone="blue" />, <Stat key="r" label="Savings rate" value={`${s.savingsRate}%`} tone="lavender" />])}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title={`Income vs expenses (${c}, 6 months)`}><BarsChart data={trend} x="month" bars={[{ key: 'income', label: 'Income', color: '#7FC8A9' }, { key: 'expenses', label: 'Expenses', color: '#E76F6F' }]} format={fmt} /></Card>
            <Card title={`Spending by category (${c})`}>{cats.length ? <DonutChart data={cats.map((x) => ({ name: label(x.category), value: fromMinor(x.amount_minor, c) }))} format={fmt} /> : <p className="muted">No expenses this month.</p>}</Card>
          </div>
          <Card title="Net worth">
            <div className="flex flex-wrap gap-4 text-sm">{Object.entries(netWorth.byCur).map(([k, v]) => <div key={k}><div className="text-xs text-muted">{k}</div><div className="text-lg font-semibold">{money(v, k)}</div></div>)}</div>
            <div className="mt-3 text-sm">{netWorth.missing.length ? <span className="text-muted">Total in {base} unavailable — add exchange rates for {netWorth.missing.join(', ')}.</span> : <>Total in {base}: <b>{money(netWorth.total, base)}</b> <span className="text-xs text-muted">(using your saved rates)</span></>}</div>
          </Card>
          {budgetUse.some((b) => b.status !== 'ok') && <Card title="Budget alerts">{budgetUse.filter((b) => b.status !== 'ok').map((b, i) => <div key={i} className="text-sm">{b.status === 'over' ? '🔴' : '🟠'} {label(b.category ?? 'Total')}: {b.percent}% used ({money(b.spent, b.currency)} of {money(b.budget, b.currency)})</div>)}</Card>}
        </div>))}
      {tab === 'transactions' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <select className="input w-44" value={filter.account} onChange={(e) => setFilter({ ...filter, account: e.target.value })} aria-label="Account"><option value="">All accounts</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
            <select className="input w-32" value={filter.kind} onChange={(e) => setFilter({ ...filter, kind: e.target.value })} aria-label="Type"><option value="">All types</option>{['income', 'expense', 'transfer'].map((k) => <option key={k} value={k}>{label(k)}</option>)}</select>
            <select className="input w-40" value={filter.category} onChange={(e) => setFilter({ ...filter, category: e.target.value })} aria-label="Category"><option value="">All categories</option>{[...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES].map((k) => <option key={k} value={k}>{label(k)}</option>)}</select>
            <button className="btn-outline ml-auto" onClick={() => exportCsv(`transactions-${month}`, txTable)}>CSV</button>
            <button className="btn-outline" onClick={() => void exportPdf(`finance-${month}`, `Finance report ${month}`, [txTable], summary.map((s) => `${s.currency}: income ${money(s.income, s.currency)} · expenses ${money(s.expenses, s.currency)} · net ${money(s.net, s.currency)} · savings rate ${s.savingsRate}%`))}>PDF</button>
          </div>
          {!list.length ? <Empty title="No transactions this month" /> : <div className="card overflow-x-auto p-0"><table className="w-full min-w-[640px] text-sm">
            <thead className="bg-surface-2 text-left text-xs text-muted"><tr>{['Date', 'Category', 'Account', 'Amount', 'Note'].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
            <tbody>{list.map((t) => <tr key={t.id} className="cursor-pointer border-t border-border hover:bg-surface-2" onClick={() => setModal({ kind: 'txn', value: t })}>
              <td className="px-3 py-2">{fmtDate(t.occurred_on, 'd MMM')}</td><td className="px-3 py-2">{t.kind === 'transfer' ? 'Transfer' : label(t.category)}</td>
              <td className="px-3 py-2">{accName(t.account_id)}{t.transfer_account_id ? ` → ${accName(t.transfer_account_id)}` : ''}</td>
              <td className={`px-3 py-2 font-medium ${t.kind === 'income' ? 'text-green' : t.kind === 'expense' ? 'text-coral' : ''}`}>{t.kind === 'expense' ? '−' : t.kind === 'income' ? '+' : ''}{money(t.amount_minor, t.currency)}</td>
              <td className="px-3 py-2 text-muted">{t.note}</td></tr>)}</tbody></table></div>}
        </div>)}
      {tab === 'accounts' && <div className="space-y-3"><div className="flex justify-end"><button className="btn-primary" onClick={() => setModal({ kind: 'acc', value: 'new' })}><Plus size={14} /> Account</button></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{balances.map(({ a, bal, err }) => <button key={a.id} className="card text-left hover:border-blue" onClick={() => setModal({ kind: 'acc', value: a })}>
          <div className="text-xs text-muted">{label(a.kind)} · {a.currency}</div><div className="font-semibold">{a.name}</div><div className="mt-2 text-xl font-semibold">{err ? <span className="text-sm text-coral">{err}</span> : money(bal, a.currency)}</div></button>)}</div></div>}
      {tab === 'budgets' && <div className="space-y-3"><div className="flex justify-end"><button className="btn-primary" onClick={() => setModal({ kind: 'budget', value: 'new' })}><Plus size={14} /> Budget</button></div>
        {!budgetUse.length ? <Empty title="No budgets for this month" /> : budgetUse.map((b, i) => { const row = budgets.filter((x) => x.month.slice(0, 7) === month)[i]; return (
          <button key={i} className="card block w-full text-left" onClick={() => row && setModal({ kind: 'budget', value: row })}>
            <div className="flex justify-between text-sm"><b>{label(b.category ?? 'Total spending')}</b><Badge color={b.status === 'over' ? '#E76F6F' : b.status === 'warning' ? '#F4A261' : '#7FC8A9'}>{b.percent}%</Badge></div>
            <Progress value={b.percent} color={b.status === 'over' ? 'var(--coral)' : b.status === 'warning' ? 'var(--amber)' : 'var(--green)'} className="my-2" />
            <div className="text-xs text-muted">{money(b.spent, b.currency)} spent of {money(b.budget, b.currency)} · {money(b.remaining, b.currency)} left</div></button>); })}</div>}
      {tab === 'savings' && <div className="space-y-3"><div className="flex justify-end"><button className="btn-primary" onClick={() => setModal({ kind: 'goal', value: 'new' })}><Plus size={14} /> Savings goal</button></div>
        {!goals.length ? <Empty title="No savings goals" hint="Link income or transfers to a goal to track progress." /> : <div className="grid gap-3 sm:grid-cols-2">{goals.map((g) => { let p = { saved: 0, percent: 0 }; let err = ''; try { p = savingsProgress(g, txns); } catch (e) { err = (e as Error).message; } return (
          <button key={g.id} className="card text-left" onClick={() => setModal({ kind: 'goal', value: g })}><b>{g.name}</b><div className="text-xs text-muted">{g.target_date ? `by ${fmtDate(g.target_date)}` : 'No deadline'}</div>
            <Progress value={p.percent} className="my-2" /><div className="text-sm">{err ? <span className="text-coral">{err}</span> : <>{money(p.saved, g.currency)} of {money(g.target_minor, g.currency)} ({p.percent}%)</>}</div></button>); })}</div>}</div>}
      {tab === 'rates' && <div className="space-y-3"><div className="flex justify-end"><button className="btn-primary" onClick={() => setModal({ kind: 'rate', value: 'new' })}><Plus size={14} /> Rate</button></div>
        <Card><p className="mb-2 text-xs text-muted">Rates are entered by you and used only where you ask for a converted total. No live rate feed is connected.</p>
          {!(rates ?? []).length ? <p className="muted">No exchange rates.</p> : (rates ?? []).map((r) => <button key={r.id} className="flex w-full justify-between border-t border-border py-1.5 text-sm" onClick={() => setModal({ kind: 'rate', value: r })}><span>1 {r.base} = {Number(r.rate)} {r.quote}</span><span className="text-muted">as of {fmtDate(r.as_of)}</span></button>)}</Card></div>}

      {modal?.kind === 'txn' && <CrudModal entity="transactions" title="transaction" schema={transactionSchema} value={modal.value as Transaction | 'new'} onClose={() => setModal(null)} wide
        fields={txFields} defaults={withCurrency({ kind: 'expense', account_id: accs[0]?.id, category: 'food', occurred_on: today() })}
        extraValidate={(v) => { const a = accs.find((x) => x.id === v.account_id), b = accs.find((x) => x.id === v.transfer_account_id); return v.kind === 'transfer' && a && b && a.currency !== b.currency && !v.transfer_amount_minor ? { transfer_amount_minor: 'Enter the amount received in ' + b.currency } : ({} as Record<string, string>); }}
        transform={(v) => { const { transfer_currency: _t, ...rest } = withCurrency(v); void _t; return { ...rest, category: v.kind === 'transfer' ? 'transfer' : v.category }; }} />}
      {modal?.kind === 'acc' && <CrudModal entity="financial_accounts" title="account" schema={accountSchema} value={modal.value as FinancialAccount | 'new'} onClose={() => setModal(null)}
        fields={[{ name: 'name', label: 'Name', type: 'text', required: true }, { name: 'kind', label: 'Type', type: 'select', required: true, options: opts(ACCOUNT_KINDS) },
          { name: 'currency', label: 'Currency', type: 'select', required: true, options: opts(CURRENCIES), disabled: modal.value !== 'new' }, { name: 'opening_balance_minor', label: 'Opening balance', type: 'money', currencyField: 'currency', required: true },
          { name: 'is_archived', label: 'Archived', type: 'checkbox', placeholder: 'Hide this account' }]}
        defaults={{ kind: 'bank', currency: base, opening_balance_minor: 0, is_archived: false }} />}
      {modal?.kind === 'budget' && <CrudModal entity="budgets" title="budget" schema={budgetSchema} value={modal.value as Budget | 'new'} onClose={() => setModal(null)}
        fields={[{ name: 'month', label: 'Month (first day)', type: 'date', required: true }, { name: 'category', label: 'Category (empty = total)', type: 'select', options: opts(EXPENSE_CATEGORIES) },
          { name: 'currency', label: 'Currency', type: 'select', required: true, options: opts(CURRENCIES) }, { name: 'amount_minor', label: 'Amount', type: 'money', currencyField: 'currency', required: true }]}
        defaults={{ month: `${month}-01`, currency: c }} />}
      {modal?.kind === 'goal' && <CrudModal entity="savings_goals" title="savings goal" schema={savingsGoalSchema} value={modal.value as SavingsGoal | 'new'} onClose={() => setModal(null)}
        fields={[{ name: 'name', label: 'Name', type: 'text', required: true }, { name: 'currency', label: 'Currency', type: 'select', required: true, options: opts(CURRENCIES) },
          { name: 'target_minor', label: 'Target', type: 'money', currencyField: 'currency', required: true }, { name: 'target_date', label: 'Target date', type: 'date' }]} defaults={{ currency: base }} />}
      {modal?.kind === 'rate' && <CrudModal entity="exchange_rates" title="exchange rate" value={modal.value as Rate | 'new'} onClose={() => setModal(null)}
        fields={[{ name: 'base', label: 'From', type: 'select', required: true, options: opts(CURRENCIES) }, { name: 'quote', label: 'To', type: 'select', required: true, options: opts(CURRENCIES) },
          { name: 'rate', label: 'Rate (1 from = ? to)', type: 'number', min: 0, required: true }, { name: 'as_of', label: 'As of', type: 'date', required: true }]}
        extraValidate={(v) => (v.base === v.quote ? { quote: 'Choose a different currency' } : !(Number(v.rate) > 0) ? { rate: 'Must be positive' } : ({} as Record<string, string>))}
        defaults={{ base: 'USD', quote: base, as_of: today() }} />}
    </div>
  );
}
