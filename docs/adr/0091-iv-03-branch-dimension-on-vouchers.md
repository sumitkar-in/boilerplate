# ADR 0091 — IV-03: A nullable `branch_id` on the voucher header

- Status: accepted
- Alignment with boilerplate: Adapted
- Date: 2026-12-12
- Deciders: architecture owner

## Context

Branch-wise trial balances and statements need the branch on each voucher. `ac_vouchers` is append-only (triggers block UPDATE), so existing rows can never be backfilled, and the column is cheap to add now and impossible to add meaningfully later.

## Options considered

1. **Company-wide books only.** No branch reporting from the books, ever for the vouchers posted meanwhile.
2. **A header `branch_id` on `ac_vouchers`.** Nullable, so old and branchless vouchers stay valid.
3. **A branch on every voucher line.** More flexible, but widens the hottest append-only table and the request hash.

## Decision

Option 2, as its own small accounting migration (`0008`), before inventory posting (INV-4).
- Nullable `uuid`, **no foreign key**: module migrations apply independently and branches live in core (ADR 0089); the posting service validates the id through `BranchesService` instead.
- The branch joins the idempotency request hash **only when present**, as bills did, so every existing hash and the pinned-hash unit test stay unchanged.
- Reports filter by branch with an optional `branchId` parameter; no report changes are made in this PR.

## Consequences for the affected modules

- Vouchers posted before the column exists have no branch; branch-wise reports start from the first branch-tagged voucher.
- Inventory documents pass their branch when posting journals, so a transfer's two vouchers carry the source and destination branches.

## Links

[ADR 0089](0089-iv-01-branches-in-core-org.md), [docs/modules/inventory-module.md](../modules/inventory-module.md) section 7
