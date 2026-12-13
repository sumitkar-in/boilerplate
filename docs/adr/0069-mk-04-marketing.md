# ADR 0069 — MK-04: Marketing

- Status: accepted
- Date: 2026-12-10
- Deciders: platform architecture owners

## Context

Simple, verified ingress. This decision is part of the platform baseline in [PLAN.md](../PLAN.md) §3 and must hold across all packs and tenants.

## Options considered

1. Adopt the decision below as a platform-wide rule, enforced by tooling where possible.
2. Leave the choice to each module (rejected: inconsistent behaviour and drift between modules).

## Decision

One app-level webhook routed by `phone_number_id`.

## Consequences

- Positive: Simple, verified ingress.
- Negative: the rule constrains module authors; exceptions need a new ADR that supersedes this one.
- Follow-ups: later tasks implement and enforce it; accepted ADRs are superseded, never edited.

## Links

- [DECISIONS.md](../architecture/DECISIONS.md) row MK-04
- [PLAN.md](../PLAN.md)
