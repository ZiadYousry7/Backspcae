// Shared validation (forms on web + mobile, and pre-sync checks). Mirrors DB constraints.
import { z } from 'zod';
import {
  ACCOUNT_KINDS, ACTIVITY_TYPES, BOOK_STATUSES, COSTING_CATEGORIES, DATE_TYPES, GOAL_CATEGORIES, GOAL_STATUSES,
  HABIT_FREQUENCIES, HABIT_TYPES, MOODS, PRIORITIES, PROJECT_STATUSES, TASK_STATUSES, TRIP_ITEM_KINDS, WORKSPACES,
} from './constants';

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const optDate = dateKey.nullable().optional();
const time = z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Use HH:mm').nullable().optional();
const currency = z.string().regex(/^[A-Z]{3}$/, '3-letter currency code');
const minor = z.number().int().nonnegative();
const positiveMinor = z.number().int().positive('Amount must be greater than zero');
const title = (max = 200) => z.string().trim().min(1, 'Required').max(max);
const endAfterStart = <T extends Record<string, unknown>>(a: keyof T & string, b: keyof T & string, msg: string) =>
  (v: T, ctx: z.RefinementCtx) => {
    if (v[a] && v[b] && String(v[b]) < String(v[a])) ctx.addIssue({ code: 'custom', path: [b], message: msg });
  };

export const taskSchema = z.object({
  title: title(300),
  description: z.string().max(20000).nullable().optional(),
  workspace: z.enum(WORKSPACES),
  org_id: z.string().uuid().nullable().optional(),
  project_id: z.string().uuid().nullable().optional(),
  goal_id: z.string().uuid().nullable().optional(),
  category_id: z.string().uuid().nullable().optional(),
  priority: z.enum(PRIORITIES),
  status: z.enum(TASK_STATUSES),
  start_date: optDate, due_date: optDate, start_time: time,
  duration_min: z.number().int().min(1).max(10080).nullable().optional(),
  actual_min: z.number().int().min(0).nullable().optional(),
  assignee_id: z.string().uuid().nullable().optional(),
  reminder_at: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
}).superRefine((v, ctx) => {
  endAfterStart<typeof v>('start_date', 'due_date', 'Due date must be on or after start date')(v, ctx);
  if (v.workspace === 'work' && !v.org_id) ctx.addIssue({ code: 'custom', path: ['org_id'], message: 'Work tasks need an organization' });
  if (v.workspace === 'personal' && v.org_id) ctx.addIssue({ code: 'custom', path: ['org_id'], message: 'Personal tasks cannot belong to an organization' });
});

export const projectSchema = z.object({
  name: title(), description: z.string().nullable().optional(), objective: z.string().nullable().optional(),
  workspace: z.enum(WORKSPACES), org_id: z.string().uuid().nullable().optional(),
  start_date: optDate, deadline: optDate, priority: z.enum(PRIORITIES), status: z.enum(PROJECT_STATUSES),
  project_owner_id: z.string().uuid().nullable().optional(), budget_minor: minor.nullable().optional(), currency: currency.nullable().optional(),
}).superRefine((v, ctx) => endAfterStart<typeof v>('start_date', 'deadline', 'Deadline must be after start')(v, ctx));

export const goalSchema = z.object({
  title: title(), description: z.string().nullable().optional(), category: z.enum(GOAL_CATEGORIES),
  start_date: optDate, target_date: optDate, target_value: z.number().positive().nullable().optional(),
  current_value: z.number().min(0), unit: z.string().max(30).nullable().optional(),
  priority: z.enum(PRIORITIES), status: z.enum(GOAL_STATUSES), notes: z.string().nullable().optional(),
}).superRefine((v, ctx) => endAfterStart<typeof v>('start_date', 'target_date', 'Target date must be after start')(v, ctx));

export const habitSchema = z.object({
  name: title(120), description: z.string().nullable().optional(), habit_type: z.enum(HABIT_TYPES),
  target_value: z.number().positive(), unit: z.string().max(20).nullable().optional(), frequency: z.enum(HABIT_FREQUENCIES),
  schedule_days: z.array(z.number().int().min(0).max(6)).min(1, 'Pick at least one day'),
  times_per_period: z.number().int().min(1).max(31), color: z.string(), start_date: dateKey, reminder_time: time,
});

export const accountSchema = z.object({ name: title(120), kind: z.enum(ACCOUNT_KINDS), currency, opening_balance_minor: z.number().int() });
export const transactionSchema = z.object({
  account_id: z.string().uuid('Choose an account'), kind: z.enum(['income', 'expense', 'transfer']), category: z.string().min(1),
  amount_minor: positiveMinor, currency, occurred_on: dateKey, note: z.string().max(500).nullable().optional(),
  transfer_account_id: z.string().uuid().nullable().optional(), transfer_amount_minor: positiveMinor.nullable().optional(),
  savings_goal_id: z.string().uuid().nullable().optional(),
}).superRefine((v, ctx) => {
  if (v.kind === 'transfer' && !v.transfer_account_id) ctx.addIssue({ code: 'custom', path: ['transfer_account_id'], message: 'Choose the target account' });
  if (v.kind === 'transfer' && v.transfer_account_id === v.account_id) ctx.addIssue({ code: 'custom', path: ['transfer_account_id'], message: 'Choose a different account' });
});
export const budgetSchema = z.object({
  month: dateKey.refine((d) => d.endsWith('-01'), 'Budget month must be the 1st'), category: z.string().nullable().optional(), currency, amount_minor: positiveMinor,
});
export const savingsGoalSchema = z.object({ name: title(120), target_minor: positiveMinor, currency, target_date: optDate });

export const eventSchema = z.object({
  title: title(), description: z.string().nullable().optional(), starts_at: z.string().min(1), ends_at: z.string().nullable().optional(),
  all_day: z.boolean(), location: z.string().nullable().optional(), category: z.string(), reminder_minutes: z.number().int().min(0).max(40320).nullable().optional(),
}).superRefine((v, ctx) => endAfterStart<typeof v>('starts_at', 'ends_at', 'End must be after start')(v, ctx));
export const importantDateSchema = z.object({
  name: title(160), date_type: z.enum(DATE_TYPES), event_date: dateKey, year_known: z.boolean(),
  relationship: z.string().nullable().optional(), notes: z.string().nullable().optional(), reminder_days: z.array(z.number().int().min(0).max(60)),
});

export const tripSchema = z.object({
  title: title(160), destination: z.string().min(1), country: z.string().nullable().optional(), start_date: dateKey, end_date: dateKey,
  description: z.string().nullable().optional(), budget_minor: minor.nullable().optional(), currency,
  transportation: z.string().nullable().optional(), accommodation: z.string().nullable().optional(), companions: z.array(z.string()),
}).superRefine((v, ctx) => endAfterStart<typeof v>('start_date', 'end_date', 'Trip must end after it starts')(v, ctx));
export const tripItemSchema = z.object({ trip_id: z.string().uuid(), kind: z.enum(TRIP_ITEM_KINDS), title: title(), day_date: optDate, start_time: time, location: z.string().nullable().optional(), confirmation_code: z.string().nullable().optional(), notes: z.string().nullable().optional() });

export const activitySchema = z.object({
  activity_type: z.enum(ACTIVITY_TYPES), activity_date: dateKey, duration_min: z.number().int().min(1).max(1440),
  distance_m: z.number().int().min(0).nullable().optional(), steps: z.number().int().min(0).nullable().optional(),
  calories: z.number().int().min(0).nullable().optional(), notes: z.string().nullable().optional(),
});

export const bookSchema = z.object({
  title: title(300), author: z.string().nullable().optional(), cover_url: z.string().url().nullable().optional().or(z.literal('')),
  category: z.string().nullable().optional(), total_pages: z.number().int().positive().nullable().optional(),
  current_page: z.number().int().min(0), status: z.enum(BOOK_STATUSES), rating: z.number().int().min(1).max(5).nullable().optional(),
  review: z.string().nullable().optional(), is_favorite: z.boolean(),
}).superRefine((v, ctx) => {
  if (v.total_pages && v.current_page > v.total_pages) ctx.addIssue({ code: 'custom', path: ['current_page'], message: 'Current page exceeds total pages' });
});

export const journalSchema = z.object({
  entry_date: dateKey, title: z.string().max(200).nullable().optional(), body: z.string().max(100000).nullable().optional(),
  mood: z.enum(MOODS).nullable().optional(), gratitude: z.array(z.string().max(300)), highlights: z.string().nullable().optional(),
  challenges: z.string().nullable().optional(), reflections: z.string().nullable().optional(), tags: z.array(z.string()),
});
export const moodSchema = z.object({ log_date: dateKey, mood: z.enum(MOODS), note: z.string().max(500).nullable().optional() });

export const learningSchema = z.object({
  title: title(), kind: z.enum(['course', 'skill', 'certification', 'program', 'other']), status: z.enum(['planned', 'active', 'completed', 'paused', 'cancelled']),
  provider: z.string().nullable().optional(), start_date: optDate, deadline: optDate, target_hours: z.number().positive().nullable().optional(),
  progress_pct: z.number().min(0).max(100),
});

export const meetingSchema = z.object({
  title: title(), starts_at: z.string().min(1), ends_at: z.string().nullable().optional(), workspace: z.enum(WORKSPACES),
  org_id: z.string().uuid().nullable().optional(), project_id: z.string().uuid().nullable().optional(), npd_project_id: z.string().uuid().nullable().optional(),
  location: z.string().nullable().optional(), online_link: z.string().url().nullable().optional().or(z.literal('')),
  agenda: z.string().nullable().optional(), notes: z.string().nullable().optional(), decisions: z.string().nullable().optional(),
});

// ------------------------------- NPD ----------------------------------
export const npdIdeaSchema = z.object({
  org_id: z.string().uuid(), name: title(), category: z.string().min(1, 'Required'), description: z.string().min(10, 'Describe the product (10+ characters)'),
  business_opportunity: z.string().nullable().optional(), target_customer: z.string().nullable().optional(), target_market: z.string().nullable().optional(),
  customer_problem: z.string().nullable().optional(), competitor_products: z.string().nullable().optional(),
  expected_price_minor: minor.nullable().optional(), est_cost_minor: minor.nullable().optional(), currency,
  expected_volume: z.number().nonnegative().nullable().optional(), volume_unit: z.string().nullable().optional(),
  strategic_importance: z.enum(['low', 'medium', 'high', 'critical']),
});
export const npdSampleSchema = z.object({
  project_id: z.string().uuid(), sample_code: z.string().min(1), version_no: z.number().int().min(1), sample_date: dateKey,
  formulation_id: z.string().uuid().nullable().optional(), ingredients: z.string().nullable().optional(), cost_minor: minor.nullable().optional(),
  currency, feedback: z.string().nullable().optional(), quality_evaluation: z.string().nullable().optional(),
  status: z.enum(['draft', 'submitted']),
});
export const costingLineSchema = z.object({
  category: z.enum(COSTING_CATEGORIES), label: z.string().min(1), quantity: z.number().positive(), unit: z.string().min(1),
  unit_cost_minor: minor, is_variable: z.boolean(),
});
export const forecastSchema = z.object({
  project_id: z.string().uuid(), period_start: dateKey, period_end: dateKey, channel: z.string().min(1), quantity: z.number().nonnegative(),
  unit: z.string().min(1), expected_revenue_minor: minor.nullable().optional(), currency,
}).superRefine((v, ctx) => endAfterStart<typeof v>('period_start', 'period_end', 'Period end must be after start')(v, ctx));
export const decisionSchema = z.object({
  request_id: z.string().uuid(), decision: z.enum(['approved', 'rejected', 'changes_requested']), comments: z.string().nullable().optional(),
}).superRefine((v, ctx) => {
  if (v.decision !== 'approved' && (v.comments ?? '').trim().length < 3) ctx.addIssue({ code: 'custom', path: ['comments'], message: 'A reason is required' });
});

/** Field-level errors as a flat map for forms. */
export function fieldErrors(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of err.issues) { const k = i.path.join('.') || '_'; if (!out[k]) out[k] = i.message; }
  return out;
}
