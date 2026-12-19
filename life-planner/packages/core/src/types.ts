import type { Database } from './db.types';

export type { Database, Json } from './db.types';
type Tables = Database['public']['Tables'];
export type EntityName = keyof Tables & string;
export type Row<E extends EntityName> = Tables[E]['Row'];

/** Fields the server owns; clients never send them. */
export const SERVER_FIELDS = ['owner_id', 'version', 'server_seq', 'updated_at'] as const;
export type Draft<E extends EntityName> = Omit<Row<E>, (typeof SERVER_FIELDS)[number] | 'deleted_at'>;

export type Task = Row<'tasks'>;
export type Project = Row<'projects'>;
export type Goal = Row<'goals'>;
export type GoalMilestone = Row<'goal_milestones'>;
export type Habit = Row<'habits'>;
export type HabitLog = Row<'habit_logs'>;
export type CalendarEvent = Row<'events'>;
export type ImportantDate = Row<'important_dates'>;
export type Trip = Row<'trips'>;
export type Activity = Row<'activities'>;
export type FinancialAccount = Row<'financial_accounts'>;
export type Transaction = Row<'transactions'>;
export type Budget = Row<'budgets'>;
export type SavingsGoal = Row<'savings_goals'>;
export type Book = Row<'books'>;
export type ReadingSession = Row<'reading_sessions'>;
export type JournalEntry = Row<'journal_entries'>;
export type MoodLog = Row<'mood_logs'>;
export type Meeting = Row<'meetings'>;
export type NpdProject = Row<'npd_projects'>;
export type NpdSample = Row<'npd_samples'>;
export type NpdFormulation = Row<'npd_formulations'>;
export type NpdFormulationItem = Row<'npd_formulation_items'>;
export type NpdCosting = Row<'npd_costings'>;
export type NpdCostingLine = Row<'npd_costing_lines'>;
export type NpdForecast = Row<'npd_forecasts'>;
export type NpdApprovalRequest = Row<'npd_approval_requests'>;
export type NpdApprovalDecision = Row<'npd_approval_decisions'>;
export type StockItem = Row<'stock_items'>;
export type UnitConversion = Row<'unit_conversions'>;
export type OrgMember = Row<'org_members'>;
export type Department = Row<'departments'>;
export type NotificationRow = Row<'notifications'>;
