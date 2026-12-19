# LIFE PLANNER 2.0 — Product Requirements Document

Owner: Ziad (system owner / super admin) · Status: Approved baseline · Version 1.0

## 1. Vision
One application that runs the owner's **personal life**, **professional work**, and the company's
**New Product Development (NPD)** pipeline — on iOS, Android and Web, **online and offline**.

Opening the app must answer within 5 seconds:
1. What must I do today? 2. What matters this week? 3. Am I on track (goals, habits, money, health)?
4. Which business projects / NPD gates need my decision?

## 2. Non-negotiable decisions (locked — change only with owner approval)
| # | Decision | Consequence |
|---|----------|-------------|
| D1 | **Full offline support** on all platforms | Local DB (IndexedDB web / SQLite mobile), operation queue, field-level 3-way merge, conflicts surfaced to the user, sync status always visible |
| D2 | **Fixed 10 NPD stages** | Stages are a DB enum + trigger-enforced state machine; only tasks/checklists/criteria *inside* stages are configurable |
| D3 | **Hybrid access model** | Owner administers everything business-side; invited users see only what they are assigned; **personal data is never visible to anyone but its owner** (no admin bypass) |

## 3. Personas
| Persona | Needs |
|---|---|
| Owner (C-level) | Executive dashboards, decisions queue, NPD pipeline, personal life OS |
| Manager / Project Manager | Assign, track, approve, report |
| Department Collaborator (R&D, Quality, Finance…) | Assigned NPD work, samples, reviews, approvals |
| Team Member | My tasks, comments, uploads, submit for review |
| Viewer | Read-only reports |

## 4. Modules & scope (MVP = must ship; v1.1 = next)
| Code | Module | MVP scope | v1.1 |
|---|---|---|---|
| A | Life Dashboard | Today, priorities, progress %, habits today, goals, money, activity, reading, events; widget show/hide/reorder/size; light/dark | Drag-resize grid |
| B | My Tasks | Personal/Work/Combined workspaces; full task fields; 7 statuses; 4 priorities; My Day, Upcoming, Overdue, All, Kanban (DnD), Calendar, Timeline, Completed; Top-3; checklist; dependencies; recurrence; smart suggestions (non-destructive) | Hourly timeline DnD |
| C | Work Management | Organizations, departments (configurable), roles, projects (5 statuses), milestones, meetings → follow-up tasks, executive dashboard, reports | Gantt critical path |
| D | NPD | 10 fixed stages, idea queue, project workspace (15 tabs), samples & comparison, formulations, costing versions, approvals engine (immutable), forecasts & warehouse planning, documents, risks, launch, post-launch | ERP integration |
| E | Goals | 10 categories, targets, milestones, action steps, progress, overdue/approaching | |
| F | Habits | yes/no, numeric, time, repetition; daily/weekly/monthly/custom schedules; streaks; heat-map | |
| G | Calendar | Unified (tasks, events, birthdays, trips, goals, NPD milestones, meetings); category filters; month/week/agenda | |
| H | Personal Finance | Accounts, income/expense, budgets, savings goals, multi-currency (no mixing w/o rate), charts, CSV/PDF | Bank import |
| I | Fitness | Manual logs (walk/run/cycle/gym/other), charts, PRs | Apple Health / Health Connect (architecture ready) |
| J | Travel | Trips, itinerary, activities, expenses, packing, documents, timeline | |
| K | Birthdays & Dates | Annual recurrence, days-remaining, monthly/annual view | |
| L/M | Reading & Bookshelf | Books, sessions, targets, streak; shelf UI with covers, rating, reviews, favorites | |
| N | Journal | Mood, gratitude, highlights, challenges, reflections; private | |
| O | Year in Pixels | 365-day mood grid, monthly/annual analytics | |
| P | Analytics & Reports | Personal vs Professional analytics; CSV/Excel/PDF | Scheduled email reports |
| Q | Settings & Admin | Profile, theme, currency, timezone, org members/roles, departments, notification prefs, automations, sync log | |

## 5. Key business rules
1. **Currency**: amounts stored as integer minor units + ISO currency. Totals are computed per currency; cross-currency totals require an explicit rate (`exchange_rates`), else shown separately.
2. **Units** (KG, units, plates, cartons…): quantities never combined without a `unit_conversions` rule for that product.
3. **NPD**: forward-only stage progression, one stage at a time; entering Stage 8 requires all mandatory Stage‑7 approvals = Approved; approvals are insert-only; self-approval blocked unless the org admin flag allows it; official start date defaults to first formal presentation date (configurable).
4. **Approved formulations and costing versions are locked** (DB-enforced). Changes = new version.
5. **Procurement planning** uses *approved* sales forecasts only; system *recommends* purchase quantities but **never issues POs**.
6. **Smart suggestions** never change deadlines or assignments automatically — they propose, user accepts.
7. **Offline approvals** stay `pending_sync` until the server validates and records them.
8. Marketing + direct manager are default CC on NPD project communications (configurable recipients).

## 6. Non-functional requirements
| Area | Requirement |
|---|---|
| Security | Supabase Auth, RLS on every table, server-side validation, no secrets in client, no sensitive data in localStorage |
| Privacy | Personal module tables have owner-only RLS with **no** org-admin policy |
| Performance | Dashboard interactive < 2 s on 4G; local reads < 50 ms |
| Offline | 100% of supported CRUD works offline; queue survives restarts |
| Accessibility | WCAG AA contrast, keyboard navigation, semantic HTML |
| i18n | English first; RTL-ready layout (Arabic in v1.1) |
| Audit | All business-table writes logged in `audit_logs` (who, what, when, before/after) |

## 7. Product decisions taken on ambiguous requirements
| Ambiguity | Decision | Why |
|---|---|---|
| Two task status sets (Life prompt vs Work prompt) | Use the 7-status Work set everywhere (Backlog → Cancelled) | One model, no duplication |
| Priority sets (Critical vs Urgent) | `urgent, high, medium, low` | Matches latest spec |
| Role lists differ across prompts | 6 roles: owner, manager, project_manager, department_collaborator, team_member, viewer | Latest spec (Decision 3) |
| Live GPS | **Not** implemented; routes rendered only if GPS points are imported | Spec forbids faking it |
| Push notifications | In-app + locally scheduled reminders implemented; remote push needs Expo/APNs/FCM accounts | External accounts |
| Email notifications | Outbox table + provider-agnostic interface; sending requires SMTP/Resend key | External account |
| Excel export | `.xlsx` generated client-side | No server cost |
| Existing `mafaza-pms` app | Left untouched; Life Planner is a separate monorepo in `life-planner/` | Do not overwrite working code |
