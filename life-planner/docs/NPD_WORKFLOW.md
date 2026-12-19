# NPD Workflow (Decision 2 — Fixed Stages)

## 1. Lifecycle & gates (enforced by `tg_npd_project` + `npd_gate_blockers`)
| # | Stage | Exit gate (system) | Default configurable requirements | Automations on entry |
|---|---|---|---|---|
| 1 | Idea Generation | description + category | — | owner/managers notified; plan created for 10 stages |
| 2 | Initial Evaluation | mandatory approvals | Marketing evaluation (MKT), Management decision (MGT) | stage-change notice |
| 3 | Project Initiation | project code, project owner, official start (or first presentation date), ≥1 department | — | **initial tasks created** (#1) |
| 4 | Product Development | — | — | department tasks (MKT, R&D, PRD, QA, FIN) |
| 5 | Sample Development & Testing | ≥1 approved sample | — | sample task |
| 6 | Cross-Functional Review | mandatory approvals | MKT, R&D, PRD, QA, FIN, SAL reviews | — |
| 7 | Final Approval | approved formulation + approved costing + approvals | Specs, Formula, Cost, Price, Margin, Packaging, Quality, Production, Management | — |
| 8 | Commercial Preparation | final name, product code, barcode, launch date, approved forecast, checklists | Procurement / Warehouse / Marketing / Sales readiness | readiness checklist |
| 9 | Market Launch | launch date reached | — | **launch checklist** (#6) |
| 10 | Post-Launch Evaluation | final | — | status = launched; performance tasks |

Rules: forward one stage at a time; no skip; no rename/reorder/delete (table + trigger immutable);
rework only by management from Stage ≥5 back to ≥4; project must be `active` to move.

## 2. Approval engine
```
request (pending) ──decision (insert-only)──▶ approved | rejected | changes_requested
     │                                             │
     └─ subject: stage_gate | sample | formulation | costing | forecast
                                                   └─ cascades status to the subject; approving a
                                                      formulation/costing supersedes the previous approved version
```
Stored per decision: project, stage, department, approver, decision, server date, client date (offline), comments, evidence attachments.
Escalation: `run_approval_escalations()` notifies owner/managers + direct manager when `due_at` passes (schedule via pg_cron).

## 3. Costing math (`packages/core/src/npd/costing.ts`)
* line total = quantity × unit cost (minor units)
* unit cost = Σ lines ÷ output quantity
* gross profit/unit = price − unit cost; gross margin % = profit ÷ price
* contribution margin = price − variable unit cost (only when lines are flagged variable/fixed)
* Estimated vs actual comparison per category; all within **one currency** (mixed currency → error).

## 4. Planning (`packages/core/src/npd/planning.ts`)
Inputs: **approved** forecasts, approved formulation (per batch), stock, unit conversions.
1. Demand (converted to formulation output unit — error if no conversion rule)
2. Required production = max(0, demand − finished-good stock)
3. Batches = required production ÷ batch size
4. Raw material need = batches × item qty; shortage = max(0, need − stock)
5. Output = **purchase recommendations only** — the system never issues POs.

## 5. Communication
Every project has comments, mentions, attachments (versioned), meetings and history. Default recipients:
project owner, direct manager, **Marketing**, NPD members with notify, configured CC.
R&D follow-ups: recurring meeting series (default **2 per week**, `organizations.rnd_meetings_per_week`).
