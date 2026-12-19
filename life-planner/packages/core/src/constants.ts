// Single source of truth for enumerations shared by web, mobile and tests.
// Must stay in sync with the Postgres enums/checks (verified by DB tests).

export const TASK_STATUSES = ['backlog', 'todo', 'in_progress', 'waiting', 'under_review', 'completed', 'cancelled'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  backlog: 'Backlog', todo: 'To Do', in_progress: 'In Progress', waiting: 'Waiting',
  under_review: 'Under Review', completed: 'Completed', cancelled: 'Cancelled',
};
export const OPEN_TASK_STATUSES: readonly TaskStatus[] = ['backlog', 'todo', 'in_progress', 'waiting', 'under_review'];

export const PRIORITIES = ['urgent', 'high', 'medium', 'low'] as const;
export type Priority = (typeof PRIORITIES)[number];
export const PRIORITY_LABEL: Record<Priority, string> = { urgent: 'Urgent', high: 'High', medium: 'Medium', low: 'Low' };
export const PRIORITY_RANK: Record<Priority, number> = { urgent: 0, high: 1, medium: 2, low: 3 };

export const WORKSPACES = ['personal', 'work'] as const;
export type Workspace = (typeof WORKSPACES)[number];

export const ORG_ROLES = ['owner', 'manager', 'project_manager', 'department_collaborator', 'team_member', 'viewer'] as const;
export type OrgRole = (typeof ORG_ROLES)[number];
export const ORG_ROLE_LABEL: Record<OrgRole, string> = {
  owner: 'Owner / Super Admin', manager: 'Manager', project_manager: 'Project Manager',
  department_collaborator: 'Department Collaborator', team_member: 'Team Member', viewer: 'Viewer',
};

export const PROJECT_STATUSES = ['planning', 'active', 'on_hold', 'completed', 'cancelled'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const GOAL_CATEGORIES = ['career', 'financial', 'family', 'health', 'fitness', 'education', 'religion',
  'personal_development', 'travel', 'other'] as const;
export type GoalCategory = (typeof GOAL_CATEGORIES)[number];
export const GOAL_STATUSES = ['not_started', 'active', 'completed', 'paused', 'cancelled'] as const;

export const MOODS = ['excellent', 'good', 'normal', 'bad', 'very_bad'] as const;
export type Mood = (typeof MOODS)[number];
export const MOOD_LABEL: Record<Mood, string> = { excellent: 'Excellent', good: 'Good', normal: 'Normal', bad: 'Bad', very_bad: 'Very Bad' };
/** Consistent mood colors (Year in Pixels) — same on every platform */
export const MOOD_COLOR: Record<Mood, string> = {
  excellent: '#4CAF7D', good: '#9ED9A0', normal: '#F6D365', bad: '#F4A261', very_bad: '#E76F6F',
};
export const MOOD_SCORE: Record<Mood, number> = { excellent: 5, good: 4, normal: 3, bad: 2, very_bad: 1 };

export const HABIT_TYPES = ['boolean', 'numeric', 'duration', 'count'] as const;
export type HabitType = (typeof HABIT_TYPES)[number];
export const HABIT_FREQUENCIES = ['daily', 'weekly', 'monthly', 'custom'] as const;
export type HabitFrequency = (typeof HABIT_FREQUENCIES)[number];

export const INCOME_CATEGORIES = ['salary', 'bonus', 'business', 'other_income'] as const;
export const EXPENSE_CATEGORIES = ['housing', 'food', 'transportation', 'family', 'health', 'education',
  'entertainment', 'shopping', 'subscriptions', 'charity', 'other'] as const;
export const ACCOUNT_KINDS = ['cash', 'bank', 'card', 'wallet', 'savings', 'investment'] as const;
export const CURRENCIES = ['EGP', 'USD', 'EUR', 'SAR', 'AED', 'GBP', 'KWD', 'QAR'] as const;

export const ACTIVITY_TYPES = ['walking', 'running', 'cycling', 'gym', 'other'] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export const BOOK_STATUSES = ['want_to_read', 'reading', 'completed', 'on_hold'] as const;
export type BookStatus = (typeof BOOK_STATUSES)[number];
export const BOOK_STATUS_LABEL: Record<BookStatus, string> = {
  want_to_read: 'Want to Read', reading: 'Currently Reading', completed: 'Completed', on_hold: 'On Hold',
};

export const DATE_TYPES = ['birthday', 'anniversary', 'wedding', 'family', 'personal', 'custom'] as const;
export const TRIP_ITEM_KINDS = ['itinerary', 'activity', 'place', 'reservation', 'document'] as const;

// ------------------------------- NPD ---------------------------------
/** Decision 2: fixed. Mirrors public.npd_stages (immutable in DB). */
export const NPD_STAGES = [
  { stage: 1, code: 'idea_generation', name: 'Idea Generation' },
  { stage: 2, code: 'initial_evaluation', name: 'Initial Evaluation' },
  { stage: 3, code: 'project_initiation', name: 'Project Initiation' },
  { stage: 4, code: 'product_development', name: 'Product Development' },
  { stage: 5, code: 'sample_testing', name: 'Sample Development and Testing' },
  { stage: 6, code: 'cross_functional_review', name: 'Cross-Functional Review' },
  { stage: 7, code: 'final_approval', name: 'Final Approval' },
  { stage: 8, code: 'commercial_preparation', name: 'Commercial Preparation' },
  { stage: 9, code: 'market_launch', name: 'Market Launch' },
  { stage: 10, code: 'post_launch_evaluation', name: 'Post-Launch Evaluation' },
] as const;
export type NpdStageNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
export const npdStageName = (s: number) => NPD_STAGES.find((x) => x.stage === s)?.name ?? `Stage ${s}`;

export const NPD_STATUSES = ['active', 'on_hold', 'cancelled', 'launched', 'completed'] as const;
export const APPROVAL_DECISIONS = ['approved', 'rejected', 'changes_requested'] as const;
export type ApprovalDecision = (typeof APPROVAL_DECISIONS)[number];
export const COSTING_CATEGORIES = ['raw_material', 'ingredient', 'packaging', 'direct_labor', 'manufacturing',
  'overhead', 'logistics', 'other'] as const;
export type CostingCategory = (typeof COSTING_CATEGORIES)[number];
export const QUANTITY_UNITS = ['kg', 'g', 'ton', 'unit', 'plate', 'carton', 'liter', 'ml'] as const;

/** NPD workspace tabs (PRD §4.1) */
export const NPD_TABS = ['overview', 'brief', 'timeline', 'tasks', 'departments', 'samples', 'specifications',
  'costing', 'approvals', 'documents', 'meetings', 'comments', 'risks', 'launch', 'performance'] as const;
