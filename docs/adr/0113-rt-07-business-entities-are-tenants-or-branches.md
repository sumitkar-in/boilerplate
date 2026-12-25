# ADR 0113 — RT-07: Multiple businesses: branches inside one tenant

- Status: superseded by ADR 0125
- Alignment with boilerplate: Adopted
- Date: 2026-12-24
- Deciders: Sumit

## Context

"Multiple business entities" with consolidated reports is requested. Tenant schemas must never be joined.

## Options considered

1. One tenant, many branches. 2. One tenant per legal entity, consolidated across schemas. 3. Company dimension inside a tenant.

## Decision

Option 1.
- Outlets and divisions of one legal entity are branches.
- Separate legal entities are separate tenants without consolidated reports. Option 3 needs a new ADR.

## Consequences for the affected modules

Consolidation covers branches of one tenant only.

## Links

[Retail module](../modules/retail.md) · [Checklist](../modules/retail-checklist.md)
