# Testing

Legend: **[now]** already true in the boilerplate · **[adopt]** introduce with the first module that needs it (CRM / Accounting / HRMS / Payroll) · **[later]** hardening backlog.

| Layer | Tooling | Rule |
|---|---|---|
| Unit | Jest (`apps/api`), `*.spec.ts` beside code | pure domain; fixed clock; no network |
| Property [adopt] | fast-check | money sums, allocations, trial balance = 0, schedule ends at 0 |
| Golden [adopt] | rule fixtures | tax, payroll, statements; diffs in minor units |
| Integration | real Postgres + Redis (compose) | through guards, with two tenant schemas |
| Isolation | `skills/write-isolation-test` | every new table and endpoint |
| Contract [adopt] | shared suite | every adapter driver |
| E2E | Playwright (`skills/webapp-testing`) | one happy path per module + critical money flows |
| Load | k6 (`pnpm generate:k6-scenario`, `tests/k6`) | CRUD per module; payroll run for ~5k employees; voucher posting |
| Migration | apply twice on fresh + fixture tenant | idempotent |

Rules: tests fail before the fix and pass after; no real vendor calls in CI; flaky tests are quarantined within 24 h with an owner. Coverage targets: 100% lines for the money library, >= 90% for posting/tax/payroll/leave engines, >= 80% elsewhere. Quality gate on every PR: `pnpm lint && pnpm build && pnpm --filter api test`.
