# ADR 0092 — IV-04: Limiting a user to some branches

- Status: accepted
- Alignment with boilerplate: Adapted
- Date: 2026-12-12
- Deciders: architecture owner

## Context

ADR 0091 put a branch on every voucher, so books can be reported per branch. A branch manager or a branch accountant should see and post only their own branch's books. Today every user with accounting permissions sees every branch.

## Options considered

1. **Roles per branch.** A custom role for each branch. Role sprawl, and the permission set cannot say "this branch".
2. **A branch list on the user (`org_user_branches`).** One small table in `core/org`; the permission model stays as it is.
3. **Database row-level security.** Strongest, but every tenant connection would need the user id as a session setting, and it does not fit the schema-per-tenant pooling in `withTenantDb()`.

## Decision

Option 2.
- Table `org_user_branches (user_id, branch_id)`, primary key on the pair, in every tenant schema. `branch_id` references `branches` (both belong to `core/org`; ADR 0089 only forbids foreign keys from other modules). `user_id` has no foreign key: users live in the core database.
- **Who is restricted:** a user with at least one row, unless they hold `org:user-branches:update` (admins hold `org:*`). The bypass is a permission, never a role name. A user with no rows is unrestricted, so existing tenants behave as before.
- **What a restricted user sees:** only vouchers whose branch is in their list. Vouchers without a branch are not visible to them. This covers voucher lists and detail (a voucher outside the list is a 404, not a 403, so its existence is not revealed), the day book, ledger report, trial balance, profit and loss, balance sheet, bills, settlements, ageing, allocations, and the by-branch reports (only their branches are columns and the consolidated column is their sum).
- **What a restricted user may post:** a voucher must name a branch, and it must be in their list (403 otherwise). Reversing a voucher needs the original to be visible to them, and the reversal keeps its branch. An allocation needs both the bill's voucher and the settlement voucher to be visible, so a cross-branch allocation is only possible for someone who can see both branches.
- **Master data stays shared:** ledgers, groups, parties, voucher types and tax codes are not branch-scoped. Only voucher-derived figures are.
- Assignments are replaced as a whole by an admin (`PUT org/users/:userId/branches`) and audited. Clearing the list makes the user unrestricted again.

## Consequences

- Enforcement is in the services that read vouchers, not in the database: anything that reads the tables directly (SQL, another module's code) is outside it. New readers of voucher tables must apply the scope; the e2e suite checks every current reader.
- A restricted user's ageing or ledger can differ from the consolidated figure by exactly the branches they cannot see; the consolidated total stays correct for admins.
- **One deliberate exception:** the credit warning on a sales invoice reports the party's whole receivable exposure, whatever branch it sits in, because a credit limit is a control on the party for the whole business. It shows one number, and only when the limit is exceeded.
- Per-branch roles (read-only in one branch, post in another) are out of scope; they would need the permission model to carry a branch.

## Links

[ADR 0089](0089-iv-01-branches-in-core-org.md), [ADR 0091](0091-iv-03-branch-dimension-on-vouchers.md)
