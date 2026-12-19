import { describe, expect, it } from 'vitest';
import {
  accountBalance, addMoney, budgetUtilization, canDecide, compareCostings, computeCosting, convert, convertQty,
  CurrencyMismatchError, dayProgress, expandRecurrence, fieldErrors, filterView, formatMoney, gateBlockers, goalHealth,
  goalProgress, goalSummary, habitLogId, habitStats, habitsForDay, ideaMargin, monthSummary, nextAnnualOccurrence,
  npdAccess, personalRecords, planProcurement, readingStats, scheduleConflicts, searchRows, SEARCH_SOURCES,
  spendingByCategory, suggestions, sumByCurrency, taskSchema, toCSV, toMinor, topThree, transactionSchema,
  UnitConversionError, upcomingDates, yearPixels, moodDistribution, can,
} from '../src';

const T = (o: Partial<Parameters<typeof filterView>[0][number]> & { id: string }) => ({
  title: o.id, status: 'todo', priority: 'medium', workspace: 'personal', due_date: null, start_date: null, start_time: null,
  duration_min: null, assignee_id: null, ...o,
});

describe('money — never mix currencies', () => {
  it('converts major ↔ minor with currency precision', () => {
    expect(toMinor('1,234.56', 'EGP')).toBe(123456);
    expect(toMinor(1.234, 'KWD')).toBe(1234);
    expect(formatMoney(123456, 'USD')).toBe('$1,234.56');
  });
  it('refuses to add different currencies', () => {
    expect(() => addMoney({ amount_minor: 1, currency: 'EGP' }, { amount_minor: 1, currency: 'USD' })).toThrow(CurrencyMismatchError);
  });
  it('groups totals by currency', () => {
    expect(sumByCurrency([{ a: 100, c: 'EGP' }, { a: 50, c: 'USD' }, { a: 25, c: 'EGP' }], (x) => ({ amount_minor: x.a, currency: x.c })))
      .toEqual({ EGP: 125, USD: 50 });
  });
  it('converts only with an explicit (direct or inverse) rate', () => {
    expect(convert({ amount_minor: 10000, currency: 'USD' }, 'EGP', [{ base: 'USD', quote: 'EGP', rate: 48.5 }]).amount_minor).toBe(485000);
    expect(convert({ amount_minor: 485000, currency: 'EGP' }, 'USD', [{ base: 'USD', quote: 'EGP', rate: 48.5 }]).amount_minor).toBe(10000);
    expect(() => convert({ amount_minor: 1, currency: 'EGP' }, 'EUR', [])).toThrow(CurrencyMismatchError);
  });
});

describe('finance', () => {
  const acc = { id: 'a1', currency: 'EGP', opening_balance_minor: 100000 };
  const acc2 = { id: 'a2', currency: 'EGP', opening_balance_minor: 0 };
  const txns = [
    { kind: 'income', category: 'salary', amount_minor: 5000000, currency: 'EGP', occurred_on: '2026-12-01', account_id: 'a1' },
    { kind: 'expense', category: 'food', amount_minor: 300000, currency: 'EGP', occurred_on: '2026-12-05', account_id: 'a1' },
    { kind: 'expense', category: 'housing', amount_minor: 1500000, currency: 'EGP', occurred_on: '2026-12-02', account_id: 'a1' },
    { kind: 'transfer', category: 'transfer', amount_minor: 200000, currency: 'EGP', occurred_on: '2026-12-03', account_id: 'a1', transfer_account_id: 'a2' },
    { kind: 'expense', category: 'shopping', amount_minor: 5000, currency: 'USD', occurred_on: '2026-12-10', account_id: 'usd' },
    { kind: 'expense', category: 'food', amount_minor: 999, currency: 'EGP', occurred_on: '2026-11-30', account_id: 'a1' },
  ];
  it('computes balances including transfers', () => {
    expect(accountBalance(acc, txns.filter((t) => t.account_id !== 'usd'))).toBe(100000 + 5000000 - 300000 - 1500000 - 200000 - 999);
    expect(accountBalance(acc2, txns.filter((t) => t.account_id !== 'usd'))).toBe(200000);
  });
  it('summarizes the month per currency with savings rate', () => {
    const s = monthSummary(txns, '2026-12');
    expect(s.find((x) => x.currency === 'EGP')).toMatchObject({ income: 5000000, expenses: 1800000, net: 3200000, savingsRate: 64 });
    expect(s.find((x) => x.currency === 'USD')).toMatchObject({ expenses: 5000 });
  });
  it('ranks spending by category and tracks budgets', () => {
    expect(spendingByCategory(txns, '2026-12', 'EGP')[0]).toEqual({ category: 'housing', amount_minor: 1500000 });
    const [b] = budgetUtilization([{ month: '2026-12-01', category: 'food', currency: 'EGP', amount_minor: 350000 }], txns, '2026-12');
    expect(b).toMatchObject({ spent: 300000, percent: 86, status: 'warning' });
  });
  it('validates transfers need a different target account', () => {
    const r = transactionSchema.safeParse({ account_id: crypto.randomUUID(), kind: 'transfer', category: 'x', amount_minor: 1, currency: 'EGP', occurred_on: '2026-12-01' });
    expect(r.success).toBe(false);
    expect(fieldErrors(r.error!)).toHaveProperty('transfer_account_id');
  });
});

describe('NPD costing & margins', () => {
  const costing = {
    currency: 'EGP', output_qty: 1000, selling_price_minor: 2500,
    lines: [
      { category: 'raw_material', label: 'Formula batch', quantity: 1, unit_cost_minor: 990000 },
      { category: 'packaging', label: 'Wrapper', quantity: 1000, unit_cost_minor: 120 },
      { category: 'overhead', label: 'Factory overhead', quantity: 1, unit_cost_minor: 100000, is_variable: false },
    ],
  };
  it('computes unit cost, gross margin, contribution margin', () => {
    const r = computeCosting(costing);
    expect(r.totalCostMinor).toBe(1210000);
    expect(r.unitCostMinor).toBe(1210);
    expect(r.grossProfitPerUnitMinor).toBe(1290);
    expect(r.grossMarginPct).toBe(51.6);
    expect(r.variableUnitCostMinor).toBe(1110);
    expect(r.contributionMarginPct).toBe(55.6);
    expect(r.byCategory.packaging).toBe(120000);
  });
  it('compares estimated vs actual and refuses mixed currencies', () => {
    const actual = { ...costing, lines: [...costing.lines, { category: 'logistics', label: 'Freight', quantity: 1, unit_cost_minor: 50000 }] };
    expect(compareCostings(costing, actual).unitCost).toMatchObject({ estimated: 1210, actual: 1260, diff: 50 });
    expect(() => compareCostings(costing, { ...actual, currency: 'USD' })).toThrow();
  });
  it('idea quick margin', () => { expect(ideaMargin(2500, 1100)).toBe(56); expect(ideaMargin(null, 1)).toBeNull(); });
});

describe('NPD units & planning (approved forecasts only, never issue POs)', () => {
  const conv = [
    { item_name: 'DateFuel Bar', from_unit: 'carton', to_unit: 'unit', factor: 24 },
    { item_name: 'DateFuel Bar', from_unit: 'unit', to_unit: 'kg', factor: 0.05 },
  ];
  it('converts via explicit rules only; packaging units need a rule', () => {
    expect(convertQty(2, 'ton', 'g')).toBe(2_000_000);
    expect(convertQty(10, 'carton', 'unit', conv, 'DateFuel Bar')).toBe(240);
    expect(convertQty(10, 'carton', 'kg', conv, 'DateFuel Bar')).toBeCloseTo(12);
    expect(() => convertQty(1, 'plate', 'kg', conv, 'Other')).toThrow(UnitConversionError);
  });
  it('plans production and raw-material shortages', () => {
    const plan = planProcurement({
      productName: 'DateFuel Bar',
      forecasts: [
        { quantity: 500, unit: 'carton', status: 'approved', period_start: '2027-01-01', period_end: '2027-03-31' },
        { quantity: 9999, unit: 'carton', status: 'draft', period_start: '2027-01-01', period_end: '2027-03-31' },
      ],
      formula: { batch_size: 100, batch_unit: 'kg', status: 'approved', items: [{ ingredient: 'Date paste', quantity: 60, unit: 'kg' }, { ingredient: 'Whey', quantity: 25, unit: 'kg' }] },
      stock: [
        { item_name: 'DateFuel Bar', item_kind: 'finished_good', unit: 'carton', qty_available: 100 },
        { item_name: 'Date paste', item_kind: 'raw_material', unit: 'ton', qty_available: 0.2 },
      ],
      conversions: conv,
    });
    expect(plan.forecastQty).toBeCloseTo(600);          // 500 cartons × 24 × 0.05 kg
    expect(plan.finishedStock).toBeCloseTo(120);
    expect(plan.requiredProduction).toBeCloseTo(480);
    expect(plan.batches).toBe(4.8);
    expect(plan.materials).toEqual([
      { ingredient: 'Date paste', unit: 'kg', required: 288, available: 200, shortage: 88, recommendedPurchase: 88 },
      { ingredient: 'Whey', unit: 'kg', required: 120, available: 0, shortage: 120, recommendedPurchase: 120 },
    ]);
    expect(plan.warnings[0]).toMatch(/not approved/);
    expect(plan.purchaseOrdersIssued).toBe(false);
  });
  it('reports a missing conversion instead of guessing', () => {
    const plan = planProcurement({ productName: 'X', forecasts: [{ quantity: 1, unit: 'plate', status: 'approved', period_start: '', period_end: '' }],
      formula: { batch_size: 1, batch_unit: 'kg', status: 'approved', items: [] }, stock: [], conversions: [] });
    expect(plan.warnings.join()).toMatch(/No conversion rule/);
  });
});

describe('NPD gates & permissions (UI mirror of DB rules)', () => {
  const base = { departments: 0, approvedSamples: 0, approvedFormulation: false, approvedCosting: false, approvedForecast: false, requirements: [], today: '2026-12-19' };
  it('previews blockers per stage', () => {
    expect(gateBlockers({ ...base, stage: 1, project: {} })).toHaveLength(2);
    expect(gateBlockers({ ...base, stage: 3, project: { project_code: 'N1', project_owner_id: 'u', first_presentation_date: '2026-12-01' }, departments: 1 })).toEqual([]);
    expect(gateBlockers({ ...base, stage: 7, project: {}, requirements: [{ kind: 'approval', label: 'Management approval', is_mandatory: true, satisfied: false }] }))
      .toContain('Approval pending: Management approval');
  });
  it('mirrors approval authorization and self-approval rule', () => {
    const req = { owner_id: 'me', approver_id: null, department_id: 'qa', departmentCode: 'QA', status: 'pending' };
    expect(canDecide({ userId: 'me', role: 'owner', myDepartmentIds: [], allowSelfApproval: false, request: req }).ok).toBe(false);
    expect(canDecide({ userId: 'q', role: 'department_collaborator', myDepartmentIds: ['qa'], allowSelfApproval: false, request: req }).ok).toBe(true);
    expect(canDecide({ userId: 'x', role: 'department_collaborator', myDepartmentIds: ['rnd'], allowSelfApproval: false, request: req }).ok).toBe(false);
    expect(canDecide({ userId: 'q', role: 'project_manager', myDepartmentIds: ['qa'], allowSelfApproval: false, request: { ...req, departmentCode: 'MGT' } }).ok).toBe(false);
  });
  it('mirrors NPD project access', () => {
    const project = { owner_id: 's', project_owner_id: 'po', direct_manager_id: 'dm', cc_user_ids: [], stage: 4 };
    expect(npdAccess({ userId: 'r', role: 'department_collaborator', myDepartmentIds: ['rnd'], project, projectDepartmentIds: ['rnd'] })).toMatchObject({ read: true, write: true, govern: false });
    expect(npdAccess({ userId: 's', role: 'team_member', myDepartmentIds: [], project, projectDepartmentIds: [] })).toMatchObject({ read: true, write: false });
    expect(can('viewer', 'task.create')).toBe(false);
    expect(can('manager', 'org.grant_owner')).toBe(false);
  });
});

describe('tasks — views, conflicts, smart suggestions', () => {
  const on = '2026-12-19';
  const tasks = [
    T({ id: 'a', due_date: '2026-12-18', priority: 'high' }),
    T({ id: 'b', start_date: on, start_time: '09:00', duration_min: 90, priority: 'urgent' }),
    T({ id: 'c', start_date: on, start_time: '10:00', duration_min: 60 }),
    T({ id: 'd', due_date: '2026-12-25' }),
    T({ id: 'e', start_date: on, status: 'completed', completed_at: `${on}T10:00:00Z` }),
    T({ id: 'f', workspace: 'work', due_date: '2026-12-26', priority: 'urgent' }),
  ];
  it('filters My Day / upcoming / overdue', () => {
    expect(filterView(tasks, 'my_day', on).map((t) => t.id).sort()).toEqual(['a', 'b', 'c']);
    expect(filterView(tasks, 'upcoming', on).map((t) => t.id)).toEqual(['d', 'f']);
    expect(filterView(tasks, 'overdue', on).map((t) => t.id)).toEqual(['a']);
  });
  it('top three and daily progress', () => {
    expect(topThree(tasks, on).map((t) => t.id)).toEqual(['b', 'a', 'c']);
    expect(dayProgress(tasks, on)).toEqual({ total: 3, completed: 1, remaining: 2, percent: 33 });
  });
  it('detects overlapping time slots', () => {
    expect(scheduleConflicts(tasks, on)).toEqual([{ a: 'b', b: 'c', overlapMin: 30 }]);
  });
  it('suggests without changing anything', () => {
    const heavy = [...tasks, ...Array.from({ length: 6 }, (_, i) => T({ id: `h${i}`, start_date: on, duration_min: 90, priority: 'low' }))];
    const snapshot = JSON.stringify(heavy);
    const s = suggestions(heavy, on);
    expect(s.map((x) => x.kind)).toEqual(expect.arrayContaining(['overdue', 'no_owner', 'overloaded_day']));
    const over = s.find((x) => x.kind === 'overloaded_day')!;
    expect(over.proposal?.field).toBe('start_date');
    expect(JSON.stringify(heavy)).toBe(snapshot);
  });
  it('validates workspace/org integrity', () => {
    expect(taskSchema.safeParse({ title: 'x', workspace: 'work', priority: 'low', status: 'todo' }).success).toBe(false);
    expect(taskSchema.safeParse({ title: 'x', workspace: 'personal', priority: 'low', status: 'todo', start_date: '2026-12-10', due_date: '2026-12-01' }).success).toBe(false);
  });
});

describe('habits', () => {
  const daily = { id: 'h', habit_type: 'boolean', target_value: 1, frequency: 'daily', schedule_days: [0, 1, 2, 3, 4, 5, 6], times_per_period: 1, start_date: '2026-12-01' };
  const logs = (dates: string[], id = 'h', value = 1) => dates.map((d) => ({ habit_id: id, log_date: d, value }));
  it('computes current and longest streak; today pending does not break streak', () => {
    const s = habitStats(daily, logs(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05', '2026-12-06', '2026-12-07']), '2026-12-01', '2026-12-08');
    expect(s.longestStreak).toBe(3);
    expect(s.currentStreak).toBe(3);
    expect(s.completionRate).toBe(86);
  });
  it('custom weekday schedules skip unscheduled days', () => {
    const gym = { ...daily, frequency: 'custom', schedule_days: [1, 3, 5] }; // Mon Wed Fri
    const s = habitStats(gym, logs(['2026-12-07', '2026-12-09', '2026-12-11', '2026-12-14']), '2026-12-07', '2026-12-14');
    expect(s.scheduled).toBe(4);
    expect(s.currentStreak).toBe(4);
  });
  it('numeric targets and weekly frequency', () => {
    const water = { ...daily, habit_type: 'numeric', target_value: 8 };
    expect(habitsForDay([water], logs(['2026-12-19'], 'h', 6), '2026-12-19')[0]?.done).toBe(false);
    const weekly = { ...daily, frequency: 'weekly', times_per_period: 3 };
    const s = habitStats(weekly, logs(['2026-12-06', '2026-12-08', '2026-12-10']), '2026-12-06', '2026-12-12', 0);
    expect(s.completed).toBe(1);
  });
  it('deterministic log ids converge across devices', () => {
    expect(habitLogId('h', '2026-12-19')).toBe(habitLogId('h', '2026-12-19'));
    expect(habitLogId('h', '2026-12-19')).not.toBe(habitLogId('h', '2026-12-20'));
  });
});

describe('goals', () => {
  it('value-based and milestone-based progress', () => {
    expect(goalProgress({ id: 'g', status: 'active', target_value: 200, current_value: 50, start_date: null, target_date: null })).toBe(25);
    expect(goalProgress({ id: 'g', status: 'active', target_value: null, current_value: 0, start_date: null, target_date: null },
      [{ goal_id: 'g', is_done: true }, { goal_id: 'g', is_done: false }])).toBe(50);
  });
  it('health: behind / approaching / overdue', () => {
    const g = { id: 'g', status: 'active', target_value: 100, current_value: 10, start_date: '2026-01-01', target_date: '2027-01-01' };
    expect(goalHealth(g, '2026-12-19')).toBe('approaching');
    expect(goalHealth(g, '2026-07-01')).toBe('behind');
    expect(goalHealth({ ...g, target_date: '2026-12-01' }, '2026-12-19')).toBe('overdue');
    expect(goalSummary([g, { ...g, id: 'x', status: 'completed' }], '2026-07-01').completed).toBe(1);
  });
});

describe('dates, occasions, reading, fitness, mood', () => {
  it('recurrence expansion (R&D twice a week)', () => {
    expect(expandRecurrence('2026-12-01', { freq: 'weekly', byweekday: [0, 3] }, '2026-12-01', '2026-12-14'))
      .toEqual(['2026-12-02', '2026-12-06', '2026-12-09', '2026-12-13']);
    expect(expandRecurrence('2026-01-31', { freq: 'monthly' }, '2026-01-01', '2026-03-31')).toHaveLength(3);
  });
  it('birthday next occurrence incl. Feb 29', () => {
    expect(nextAnnualOccurrence('1990-12-25', '2026-12-19')).toEqual({ date: '2026-12-25', daysUntil: 6, yearsSince: 36 });
    expect(nextAnnualOccurrence('2000-02-29', '2027-01-01').date).toBe('2027-02-28');
    expect(upcomingDates([{ id: '1', name: 'Mom', event_date: '1960-01-05', date_type: 'birthday', year_known: true }], '2026-12-19')[0])
      .toMatchObject({ daysUntil: 17, turning: 67 });
  });
  it('reading streak and fitness records', () => {
    const r = readingStats([{ id: 'b', status: 'completed', total_pages: 300, current_page: 300, completed_on: '2026-11-01' }],
      [{ book_id: 'b', session_date: '2026-12-17', pages_read: 20 }, { book_id: 'b', session_date: '2026-12-18', pages_read: 30 }], 2026, '2026-12-19');
    expect(r).toMatchObject({ booksCompletedYear: 1, pagesYear: 50, streak: 2 });
    expect(personalRecords([{ activity_type: 'running', activity_date: 'x', duration_min: 50, distance_m: 10000, steps: null, calories: null }]).fastestRunPace).toBe(5);
  });
  it('year in pixels covers every day', () => {
    const px = yearPixels([{ log_date: '2026-03-01', mood: 'good' }], 2026);
    expect(px).toHaveLength(365);
    expect(px.find((p) => p.date === '2026-03-01')?.mood).toBe('good');
    expect(moodDistribution([{ log_date: '2026-03-01', mood: 'good' }, { log_date: '2026-03-02', mood: 'bad' }], '2026-03').average).toBe(3);
  });
});

describe('export & search', () => {
  it('CSV escapes quotes/commas and neutralizes formula injection', () => {
    const csv = toCSV([{ a: 'x,"y"', b: '=HYPERLINK("evil")' }], [{ header: 'A', value: (r) => r.a }, { header: 'B', value: (r) => r.b }]);
    expect(csv).toBe('\uFEFFA,B\r\n"x,""y""","\'=HYPERLINK(""evil"")"');
  });
  it('local search requires all terms and ranks title hits higher', () => {
    const src = SEARCH_SOURCES.find((s) => s.entity === 'tasks')!;
    const hits = searchRows(src, [{ id: '1', title: 'Pricing deck', notes: 'for board' }, { id: '2', title: 'Board', notes: 'pricing' }, { id: '3', title: 'x' }], 'pricing board');
    expect(hits.map((h) => h.id).sort()).toEqual(['1', '2']);
    expect(searchRows(src, [{ id: '9', title: 'x', notes: 'pricing board' }, { id: '8', title: 'pricing board' }], 'pricing board')[0]?.id).toBe('8');
  });
});
