# Documentation

| Folder | Contents |
|---|---|
| [`PLAN.md`](PLAN.md) | The complete implementation plan — start here |
| [`architecture/`](architecture/) | [`DECISIONS.md`](architecture/DECISIONS.md) (all architectural decisions) · [`MONEY.md`](architecture/MONEY.md) (money contract M1–M20) |
| [`modules/`](modules/) | [`TAX.md`](modules/TAX.md) · [`ACCOUNTING.md`](modules/ACCOUNTING.md) · [`PAYROLL.md`](modules/PAYROLL.md) · [`ASSETS.md`](modules/ASSETS.md) · [`MARKETING.md`](modules/MARKETING.md) |
| [`components/`](components/) | [`UI-COMPONENTS.md`](components/UI-COMPONENTS.md) · [`LIB-COMPONENTS.md`](components/LIB-COMPONENTS.md) |
| [`guides/`](guides/README.md) | Engineering, data, money and statutory, security, testing, frontend, delivery |

Reading order: PLAN → DECISIONS → MONEY → the module you are building → its tasks in `../tasks/INDEX.md` → the skills listed in each task.

Rules for keeping docs clean: PLAN.md holds the summary of every area and links to one detailed document per module; a detail lives in exactly one place; decisions are added to DECISIONS.md (and an ADR) before code changes a boundary.
