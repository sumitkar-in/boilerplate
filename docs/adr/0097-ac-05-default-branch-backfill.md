# ADR 0097 — AC-05: Default branch and one-time voucher backfill

- Status: accepted
- Alignment with boilerplate: Adapted
- Date: 2026-12-12
- Deciders: product owner

## Context

Stock needs warehouses under a branch, and branch reports showed a "no branch" column for tenants that never set one up.

## Options considered

1. Create the branch and leave posted vouchers as they are (recommended at the time).
2. Also stamp vouchers posted without a branch.
3. Create the branch only, with no default.

## Decision

Option 2, chosen by the product owner.

- Every tenant with no branch gets `MAIN`, "Main branch" (`drizzle/tenant/0005`).
- Where that is the only branch, migration `accounting/0024` writes it on vouchers that had none. The immutability trigger is disabled for that statement only, inside the migration transaction. This is a one-time exception to [ADR 0019](0019-ad-19-immutability.md); it sets an empty dimension and changes no amount, date, number or line.
- A new voucher with no branch takes the tenant's only active branch. The request hash still covers what the caller sent.

## Consequences for the affected modules

- After the backfill, a stamped voucher cannot be told from one posted to the main branch.
- Tenants with branches of their own keep their branchless vouchers.

## Links

[ADR 0089](0089-iv-01-branches-in-core-org.md), [ADR 0091](0091-iv-03-branch-dimension-on-vouchers.md)
