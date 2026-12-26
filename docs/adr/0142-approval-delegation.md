# 0142. Stand-in approvers and department conditions

## Status
Accepted for this change (made while working through the accounting checklist; open to review).

## Context
An approver who is away blocks a step until it escalates. Page 36 of the accounting spec also asks chains to
differ by department.

## Decision
- A person hands their own approvals to another active member for a fixed period (`approval_delegations`).
  Rows are never deleted; ending early sets `revoked_at`.
- Delegations are applied when reading and deciding, not copied into assignees, so expiry needs no job.
- Not transitive. Override permissions are not handed over. Nobody decides their own request through a
  stand-in. The action records `on_behalf_of`.
- Core fills `departmentId` in a request's context from a resolver that People registers, unless the
  submitting module gave one. Without People there is no department, so department chains do not match.

## Consequences
Leave, claims, loans and every other subject gain delegation without change. The screen to set one up is on
the accounting approval centre; other modules have none yet.
