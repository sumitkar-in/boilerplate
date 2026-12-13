# Best Practices (aligned to the boilerplate)

Legend: **[now]** already true in the boilerplate · **[adopt]** introduce with the first module that needs it (CRM / Accounting / HRMS / Payroll) · **[later]** hardening backlog.

| File | Covers |
|---|---|
| [ENGINEERING.md](ENGINEERING.md) | NestJS module anatomy, layering, DTOs, errors, config, generators |
| [DATA.md](DATA.md) | Schema-per-tenant, Drizzle, migrations, transactions, indexing, pagination |
| [MONEY-AND-STATUTORY.md](MONEY-AND-STATUTORY.md) | Money, tax, payroll, rules-as-data, golden tests |
| [SECURITY.md](SECURITY.md) | AuthN/Z, tenant isolation, secrets, PII, injection, SSRF |
| [TESTING.md](TESTING.md) | Jest/k6/Playwright pyramid, fixtures, coverage targets |
| [FRONTEND.md](FRONTEND.md) | Module loader, AdvancedDataTable, i18n, a11y, money in UI |
| [DELIVERY.md](DELIVERY.md) | Small PRs, flags, migrations, release, observability, ops |

Source of truth when documents disagree: `CLAUDE.md` > these guides > `docs/adr/*` > the saas-starter originals.
