import { CurrencyMismatchError, sumByCurrency } from './money';

export interface TxnLike {
  id?: string; kind: 'income' | 'expense' | 'transfer' | string; category: string; amount_minor: number;
  currency: string; occurred_on: string; account_id: string; transfer_account_id?: string | null;
  transfer_amount_minor?: number | null; deleted_at?: string | null;
}
export interface AccountLike { id: string; currency: string; opening_balance_minor: number; name?: string; deleted_at?: string | null }
export interface BudgetLike { month: string; category: string | null; currency: string; amount_minor: number; deleted_at?: string | null }

const live = <T extends { deleted_at?: string | null }>(xs: T[]) => xs.filter((x) => !x.deleted_at);
const inMonth = (t: TxnLike, month: string) => t.occurred_on.slice(0, 7) === month.slice(0, 7);

/** Account balance in the account's own currency (transfers move money between accounts). */
export function accountBalance(acc: AccountLike, txns: TxnLike[]): number {
  let bal = Number(acc.opening_balance_minor);
  for (const t of live(txns)) {
    if (t.account_id === acc.id) {
      if (t.currency !== acc.currency) throw new CurrencyMismatchError(t.currency, acc.currency);
      bal += t.kind === 'income' ? Number(t.amount_minor) : -Number(t.amount_minor);
    } else if (t.kind === 'transfer' && t.transfer_account_id === acc.id) {
      bal += Number(t.transfer_amount_minor ?? t.amount_minor);
    }
  }
  return bal;
}

export interface MonthSummary { currency: string; income: number; expenses: number; net: number; savingsRate: number }

/** One summary per currency — currencies are never mixed. */
export function monthSummary(txns: TxnLike[], month: string): MonthSummary[] {
  const t = live(txns).filter((x) => inMonth(x, month) && x.kind !== 'transfer');
  const inc = sumByCurrency(t.filter((x) => x.kind === 'income'), (x) => ({ amount_minor: Number(x.amount_minor), currency: x.currency }));
  const exp = sumByCurrency(t.filter((x) => x.kind === 'expense'), (x) => ({ amount_minor: Number(x.amount_minor), currency: x.currency }));
  const currencies = [...new Set([...Object.keys(inc), ...Object.keys(exp)])].sort();
  return currencies.map((c) => {
    const income = inc[c] ?? 0, expenses = exp[c] ?? 0, net = income - expenses;
    return { currency: c, income, expenses, net, savingsRate: income > 0 ? Math.round((net / income) * 1000) / 10 : 0 };
  });
}

export function spendingByCategory(txns: TxnLike[], month: string, currency: string) {
  const m = new Map<string, number>();
  for (const t of live(txns)) {
    if (t.kind === 'expense' && t.currency === currency && inMonth(t, month)) m.set(t.category, (m.get(t.category) ?? 0) + Number(t.amount_minor));
  }
  return [...m.entries()].map(([category, amount_minor]) => ({ category, amount_minor })).sort((a, b) => b.amount_minor - a.amount_minor);
}

export interface BudgetUse { category: string | null; currency: string; budget: number; spent: number; remaining: number; percent: number; status: 'ok' | 'warning' | 'over' }
export function budgetUtilization(budgets: BudgetLike[], txns: TxnLike[], month: string): BudgetUse[] {
  return live(budgets).filter((b) => b.month.slice(0, 7) === month.slice(0, 7)).map((b) => {
    const spent = live(txns)
      .filter((t) => t.kind === 'expense' && t.currency === b.currency && inMonth(t, month) && (b.category === null || t.category === b.category))
      .reduce((s, t) => s + Number(t.amount_minor), 0);
    const percent = Math.round((spent / Number(b.amount_minor)) * 100);
    return { category: b.category, currency: b.currency, budget: Number(b.amount_minor), spent, remaining: Number(b.amount_minor) - spent,
             percent, status: percent > 100 ? 'over' : percent >= 80 ? 'warning' : 'ok' };
  });
}

/** Last N months of income/expense for one currency (trend chart). */
export function monthlyTrend(txns: TxnLike[], months: string[], currency: string) {
  return months.map((m) => {
    const s = monthSummary(txns, m).find((x) => x.currency === currency);
    return { month: m.slice(0, 7), income: s?.income ?? 0, expenses: s?.expenses ?? 0, net: s?.net ?? 0 };
  });
}

export function savingsProgress(goal: { id: string; target_minor: number; currency: string }, txns: (TxnLike & { savings_goal_id?: string | null })[]) {
  const saved = live(txns).filter((t) => t.savings_goal_id === goal.id).reduce((s, t) => {
    if (t.currency !== goal.currency) throw new CurrencyMismatchError(t.currency, goal.currency);
    return s + (t.kind === 'expense' ? -1 : 1) * Number(t.amount_minor);
  }, 0);
  return { saved, percent: Math.min(100, Math.round((saved / Number(goal.target_minor)) * 100)) };
}
