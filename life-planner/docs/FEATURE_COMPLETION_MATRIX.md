# Feature Completion Matrix

✅ Fully implemented & tested · 🟡 Partially implemented · 🔌 Needs an external account/service · ⬜ Not implemented

| # | Module | Web | Mobile | Notes |
|---|---|---|---|---|
| A | Life Dashboard (customizable widgets) | ✅ | 🟡 Today screen | Widget order/visibility saved per user |
| B | My Tasks — Personal/Work/Combined, 7 statuses, 4 priorities | ✅ | ✅ | |
| B | Views: My Day, Upcoming, Overdue, All, Kanban (drag), List, Calendar, Weekly, Timeline, Completed | ✅ | 🟡 My Day/Upcoming/Overdue/All/Completed | |
| B | Top-3 priorities, recurring tasks, subtasks, smart suggestions (never auto-change) | ✅ | 🟡 top-3, recurrence | |
| B | Assignee limits (progress only; completion → Under review) | ✅ | ✅ | Enforced in DB too |
| C | Work projects, departments (configurable), 6 roles | ✅ | ⬜ | Admin on web |
| C | Meetings → follow-up tasks (automation) | ✅ | ⬜ | DB trigger, toggleable |
| C | Executive dashboard, PDF/Excel reports | ✅ | ⬜ | |
| D | NPD: 10 fixed stages, idea submission, gates | ✅ | 🟡 pipeline view | Immutable in DB |
| D | NPD workspace tabs (brief, plan, tasks, samples, specs/formulations, costing versions, documents, risks, approvals, meetings, launch, post-launch, stock/forecast planning) | ✅ | ⬜ | |
| D | Approvals: immutable, audited, no self-approval unless allowed, offline "Pending Synchronization" | ✅ | ✅ | |
| D | Forecast → warehouse & procurement planning (never issues POs) | ✅ | ⬜ | Recommendations only |
| D | R&D meetings 2/week default, Marketing + direct manager CC | ✅ | ⬜ | |
| E | Goals (progress, milestones) | ✅ | ⬜ | |
| F | Habits (check/count, streaks) | ✅ | 🟡 log on Today | |
| G | Unified calendar (events, tasks, meetings, dates, trips), .ics export | ✅ | 🟡 agenda | |
| H | Personal finance: accounts, transactions, budgets, savings, multi-currency, user rates, CSV/PDF | ✅ | 🟡 balances + quick add | Never mixes currencies without a rate |
| I | Fitness (manual) | ✅ | ⬜ | 🔌 Apple Health / Health Connect not connected |
| J | Travel: trips, itinerary, packing, expenses | ✅ | ⬜ | |
| K | Birthdays & important dates + reminders | ✅ | 🟡 upcoming list | Reminders via daily job |
| L | Reading & bookshelf, learning | ✅ | ⬜ | |
| M | Journal | ✅ | ✅ | |
| N | Year in Pixels / mood | ✅ | 🟡 mood picker | |
| O | Analytics personal vs professional, PDF/Excel/CSV | ✅ | ⬜ | |
| P | Settings, data export, sign out all devices | ✅ | 🟡 sign out | |
| P | Admin: members, invitations, departments, NPD config, automations, org, audit log | ✅ | ⬜ | Web by design |
| Q | In-app notifications | ✅ | ✅ | |
| Q | Email notifications | 🔌 | 🔌 | Outbox ready; needs SMTP/Resend sender |
| Q | Push notifications | ⬜ | ⬜ | 🔌 Expo Push + APNs/FCM |
| — | Global search (offline) | ✅ | ⬜ | |
| — | Automations + execution history | ✅ | ⬜ | 8 automations, history online |
| — | Audit logs | ✅ | ⬜ | |
| — | Offline-first sync: queue, retry/backoff, conflicts, manual resolution, status badge | ✅ | ✅ | Same engine on both |
| — | Auth: email+password, confirmation, reset, invitations | ✅ | 🟡 sign-in/up | Reset & invites on web |
| — | Attachments (versioned files) | ✅ online upload | ⬜ | Private storage bucket |

## External accounts required
Supabase (production project) · email provider (SMTP/Resend/Postmark) · Apple Developer · Google Play Console · Expo/EAS · web host.
Optional later: Apple HealthKit entitlement, Health Connect permissions, push credentials (APNs key, FCM).

## Platform permissions
Current builds request **no** sensitive permissions (no camera, location, contacts, health, notifications).
Adding push or health later will require: iOS `NSHealthShareUsageDescription` + HealthKit capability,
Android Health Connect permissions, and notification permission prompts.
