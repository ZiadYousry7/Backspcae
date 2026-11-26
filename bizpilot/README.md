# BizPilot

> "Your business. One dashboard."
> A mobile-first business management + commercial intelligence platform for small and medium businesses (Android + iOS).

**Status:** Milestone 0 (requirements & product decisions), **awaiting owner approval before Milestone 1.**
No application code has been written yet. That is deliberate.

## Milestone 0 documents

| # | Document | What it answers |
|---|----------|-----------------|
| 1 | [docs/01-ARCHITECTURE.md](docs/01-ARCHITECTURE.md) | Stack, tradeoffs, where the "source of truth" lives, data model outline, security, AI design |
| 2 | [docs/02-MVP-SCOPE.md](docs/02-MVP-SCOPE.md) | MVP boundary, screen inventory (~80 screens), key user flows, default role matrix |
| 3 | [docs/03-CALCULATIONS.md](docs/03-CALCULATIONS.md) | Exact definitions of every financial, inventory and commercial metric (the deterministic spec) |
| 4 | [docs/04-BUILD-PLAN.md](docs/04-BUILD-PLAN.md) | Milestones, effort, risk register, what runs locally vs. what needs external accounts |
| 5 | [DECISIONS.md](DECISIONS.md) | Architecture decision records + **open decisions that need an owner answer** |
| 6 | [ASSUMPTIONS.md](ASSUMPTIONS.md) | Defaults used until confirmed |

## Planned repository layout (from Milestone 1)

```
bizpilot/
  app/                    Flutter app (iOS + Android)
  packages/bizpilot_calc/ Pure-Dart deterministic calculations (100% unit tested)
  supabase/
    migrations/           SQL schema, RLS, posting functions
    functions/            Edge Functions (AI gateway, exports, webhooks)
    tests/                SQL/RLS tests (cross-tenant leakage tests)
    seed/                 Demo data
  shared/test-vectors/    JSON fixtures shared by Dart + TypeScript calc implementations
  docs/                   Architecture, ADRs, QA plan, release checklist
```

## Important disclaimers (will also appear in-app)

- BizPilot finance is **management reporting**, not statutory accounting or tax filing.
- BizPilot invoices are **not** Egyptian Tax Authority (ETA) e-invoices / e-receipts in the MVP.
- Forecasts and AI recommendations are estimates with stated assumptions and confidence. They are never guarantees.
