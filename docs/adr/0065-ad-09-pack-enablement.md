# ADR 0065 — AD-09: Pack enablement

- Status: superseded by ADR 0009 (module enablement)
- Date: 2026-12-10
- Deciders: platform architecture owners

## Context

Controls table count and cost. This decision is part of the platform baseline in [PLAN.md](../PLAN.md) §3 and must hold across all packs and tenants.

## Options considered

1. Adopt the decision below as a platform-wide rule, enforced by tooling where possible.
2. Leave the choice to each module (rejected: inconsistent behaviour and drift between modules).

## Decision

Packs enabled lazily on first entitlement; provisioning enables only plan packs; disabling keeps data.

## Consequences

- Positive: Controls table count and cost.
- Negative: the rule constrains module authors; exceptions need a new ADR that supersedes this one.
- Follow-ups: later tasks implement and enforce it; accepted ADRs are superseded, never edited.

## Links

- [DECISIONS.md](../architecture/DECISIONS.md) row AD-09
- [PLAN.md](../PLAN.md)
