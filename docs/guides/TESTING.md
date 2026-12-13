# Testing

| Layer | Tooling | Rule |
|---|---|---|
| Unit | Vitest/Jest | pure domain; fixed clock and IDs |
| Property | fast-check | money sums, allocations, TB = 0, rank ordering, determinism |
| Golden | rule-pack fixtures | tax, payroll, statements; diffs printed in minor units |
| Integration | Testcontainers PG 16 + Redis | through guard chain, two tenants |
| Isolation | auto-generated | every table and endpoint |
| Contract | shared suites | every adapter driver |
| E2E | Playwright | one happy path per module + critical money flows |
| Load | k6 | 5k employees payroll, 5M voucher lines, 1M issues, mixed tenants |
| Migration | runner twice + dry-run snapshot | idempotent, checksummed |

Rules: tests fail before the fix and pass after; no real vendor calls in CI; flaky tests are quarantined within 24 h with an owner; coverage gates: 100% for `libs/money`, ≥ 90% for engines (`tax-engine`, `ledger-core`, `payroll-core`), ≥ 80% elsewhere.
