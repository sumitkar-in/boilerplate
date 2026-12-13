# ADR 0093 — AC-01: Maker-checker for period lock changes

- Status: proposed
- Alignment with boilerplate: Adapted
- Date: 2026-12-12
- Deciders: architecture owner

## Context

Period locks (T-173) protect closed books, but one admin can reopen a period, post into it and lock it again. Some businesses need a second person to approve any lock change.

## Options considered

1. **The shared workflow engine (ADR 0036).** Generic, but the lock needs one step, one approver and one staleness rule.
2. **A request table in `accounting`.** Small, checked by the database, applied through the same code as a direct change.
3. **Approve only reopening.** Leaves locking a date too early (which blocks posting) unchecked.

## Decision

Option 2.

- Tenant setting `ac_settings.lock_approval_required`, off by default, so existing tenants behave as before.
- When on, setting or removing the lock date, locking a range and unlocking a range create a row in `ac_lock_change_requests` and change nothing. Approval applies the change through the same code path, in the same transaction that marks the request approved.
- The approver must not be the requester: checked in the service and by a database constraint.
- **Turning the setting off is itself a request.** Otherwise the requester could switch the check off and act alone. Turning it on applies directly.
- New action `accounting:periods:approve`. Admins hold it through `accounting:*`; members and viewers do not. No role migration is needed.
- A request for the through date records the date it saw. If the date has changed since, approval is refused (409). Every other rule (overlap, already unlocked) is checked again at approval.
- A requester may cancel their own request; an approver may reject another's with a note. Decided requests never change and are never deleted (triggers).
- The lock log and the locked range record the requester as the person who made the change; the request row records the approver.

## Consequences for the affected modules

- A business with one admin must add a second admin before anything can be approved. The screen says so.
- The lock routes answer with `{ pendingRequestId }` instead of the applied change when approval is on; clients must handle both.
- A person who controls two admin accounts can still approve their own change. The audit log shows both accounts.

## Links

[ADR 0019](0019-ad-19-immutability.md), [ADR 0024](0024-ad-24-audit.md), [ADR 0036](0036-ad-36-shared-workflow.md)
