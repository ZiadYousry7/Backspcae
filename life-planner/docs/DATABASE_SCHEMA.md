# Database Schema

Source of truth: `supabase/migrations/*.sql` (6 migrations, ~70 tables). This document is the map.

## 1. Conventions (every synced table)
| Column | Type | Owner | Purpose |
|---|---|---|---|
| `id` | uuid | client | Generated on device (offline create) |
| `owner_id` | uuid | **server** | Creator (business) / owner (personal) / recipient (notifications). Forced to `auth.uid()` for client writes |
| `created_at` | timestamptz | client (bounded) | Real creation time even if offline; future dates clamped |
| `updated_at` | timestamptz | **server** | `clock_timestamp()` at write |
| `deleted_at` | timestamptz | client | Soft delete tombstone (syncs to other devices) |
| `version` | int | **server** | +1 on every write; used for strict-conflict checks |
| `server_seq` | bigint | **server** | Global sequence; pull cursor |

Money = `bigint` minor units + `char(3)` ISO currency. Quantities = `numeric` + explicit unit.

## 2. Table map
### Foundation (`0001`)
`profiles`, `user_settings`, `organizations`, `departments`, `org_members`, `org_invitations`, `audit_logs`

### Personal — owner-only (`0002`)
| Domain | Tables |
|---|---|
| Goals | `goals`, `goal_milestones` (milestones + action steps) |
| Habits | `habits` (boolean/numeric/duration/count; daily/weekly/monthly/custom), `habit_logs` (one per habit/day) |
| Calendar | `events`, `important_dates` (birthdays, anniversaries… yearly) |
| Travel | `trips`, `trip_items` (itinerary/activity/place/reservation/document), `trip_expenses`, `trip_packing_items` |
| Fitness | `activities` (manual + `source`/`external_id`/`route` ready for Health integrations) |
| Finance | `financial_accounts`, `transactions`, `budgets`, `savings_goals`, `exchange_rates` |
| Reading | `books`, `reading_sessions` (targets in `user_settings.reading_targets`) |
| Journal | `journal_entries`, `mood_logs` (Year in Pixels, one per day) |
| Development | `learning_projects`, `learning_sessions` |

### Work (`0003`)
`projects` (personal or work), `project_members`, `project_milestones`, `project_dependencies`,
`task_categories`, `tasks`, `task_collaborators`, `task_checklist_items`, `task_dependencies`, `task_departments`,
`meetings`, `meeting_participants`, `meeting_action_items`, `comments`, `attachments`,
`notifications`, `notification_outbox`, `push_tokens`, `automations`, `automation_runs`

### NPD (`0004`)
| Area | Tables |
|---|---|
| Fixed lifecycle | `npd_stages` (10 rows, immutable), `npd_stage_history` (immutable), `npd_stage_plan` (planned/actual per stage) |
| Project | `npd_projects` (idea → post-launch, controlled fields), `npd_project_members`, `npd_project_departments`, `npd_stage_data` (department sections per stage, JSON) |
| Configurable *inside* stages | `npd_stage_requirements` (approval/document/checklist, mandatory flag), `npd_task_templates`, `npd_checklist_items` |
| R&D | `npd_formulations` (versioned, lockable), `npd_formulation_items`, `npd_samples` |
| Finance | `npd_costings` (versioned estimated/actual, lockable), `npd_costing_lines` |
| Governance | `npd_approval_requests`, `npd_approval_decisions` (insert-only) |
| Operations | `npd_forecasts`, `stock_items`, `unit_conversions`, `npd_performance`, `npd_risks` |

### Sync (`0005`) & Storage (`0006`)
`sync_entities` (registry + merge policy), `sync_operations` (idempotency), `sync_conflicts`; buckets `attachments`, `avatars`.

## 3. Deletion behaviour
| Relationship | Behaviour |
|---|---|
| User deleted | `cascade` personal data; business rows `restrict` (org owner) / `set null` (assignee) |
| Parent → child (trip → items, goal → milestones, task → checklist) | `cascade` |
| Account referenced by transactions | `restrict` (cannot lose financial history) |
| Approval request referenced by decisions | `restrict` |
| Clients | never hard-delete; `deleted_at` tombstones |

## 4. Server-side business rules (triggers)
| Trigger | Rule |
|---|---|
| `tg_sync_row` | owner/version/seq/timestamps are server-owned |
| `tg_private_parent` | child rows must belong to a parent of the same owner |
| `tg_txn_currency` | transaction currency = account currency; cross-currency transfers need explicit received amount |
| `tg_task_rules` | workspace integrity; non-managers edit progress fields only; completion requires manager |
| `tg_npd_project` | forward one stage at a time + gate checks; controlled fields; start-date rule |
| `tg_lock_versioned` / `tg_lock_children` | approved formulations/costings & their lines are frozen |
| `tg_decision_apply` | authorization, self-approval block, reasons, cascades decision to subject |
| `tg_audit` | before/after diff of all business tables |
| `tg_action_item_task` | meeting action item → follow-up task |

## 5. Indexes
`server_seq` and `owner_id` on every synced table; FK columns; `(org_id, status)`, `(assignee_id)`, `(due_date)` on tasks;
partial unique indexes for one-habit-log-per-day, one-mood-per-day, one-open-approval-per-requirement, project/product codes per org.
