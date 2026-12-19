# User Roles & Permissions (Decision 3 — Hybrid Access)

Three **separate** permission systems, enforced by Postgres RLS (server) and mirrored in `packages/core/src/permissions` (UI only).

## 1. Personal workspace — owner only
Goals, habits, journal, mood, finance, fitness, travel, reading, personal tasks/projects/events/meetings, settings.
* Single RLS policy: `owner_id = auth.uid()`.
* **No role — including the organization owner — can read another user's personal data.**
* Not written to the audit log. *Tested: `01_security.sql` (manager vs owner, owner vs member).*

## 2. Work workspace — organization roles
| Capability | Owner | Manager | Project Mgr | Dept Collaborator | Team Member | Viewer |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| See all org work data | ✅ | ✅ | — | — | — | — |
| Invite / suspend users, assign roles | ✅ | ✅ (not owner role) | — | — | — | — |
| Grant / change owner role | ✅ | — | — | — | — | — |
| Manage departments, automations, NPD stage requirements | ✅ | ✅ | — | — | — | — |
| Create projects | ✅ | ✅ | ✅ | — | — | — |
| Create tasks | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| See tasks | all | all | own projects + assigned | assigned/collab + NPD dept | assigned/collab | member projects |
| Change deadline / assignee | ✅ | ✅ | own projects | creator | creator | — |
| Update progress on assigned task | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| Mark task Completed | ✅ | ✅ | own projects | creator | → Under Review | — |
| Read audit log | ✅ | ✅ | — | — | — | — |

Project-level roles (`project_members.role`): `manager`, `member`, `viewer` add access on top of org roles.

## 3. NPD — project + department permissions
| Capability | Who |
|---|---|
| Submit idea (Stage 1) | any non-viewer member |
| Read project | owner/manager, submitter, project owner, direct manager, CC users, NPD members, members of participating departments |
| Edit project content | owner/manager, project owner, NPD `lead`/`contributor`, participating departments (submitter until Stage 2) |
| Move stage, edit controlled fields (codes, barcode, owner, launch date, status) | owner/manager, project owner, NPD `lead` |
| Send back for rework (Stage ≥5 → ≥4) | owner/manager |
| Approve | designated approver; else owner/manager; or PM/collaborator **of the request's department**; Management requests → owner/manager only |
| Approve own request | blocked unless `organizations.allow_self_approval = true` (owner setting) |
| Modify a decision | nobody (insert-only, trigger-blocked even for service role) |

Default communication recipients: project owner, direct manager, Marketing department, NPD members with `notify`, configured CC users.

## 4. Enforcement layers
1. RLS policies (read/insert/update per table)
2. BEFORE triggers (field-level rules, gates, locks, ownership)
3. SECURITY INVOKER RPCs (`sync_push`, `npd_advance_stage`) → layers 1–2 always apply
4. UI hides what the user can't do (`core/permissions`) — convenience only, never trusted
