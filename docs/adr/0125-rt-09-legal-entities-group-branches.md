# ADR 0125 — RT-09: Further companies inside a tenant, made of branches

- Status: accepted
- Alignment with boilerplate: Adopted
- Date: 2026-12-25
- Deciders: Sumit
- Supersedes: ADR 0113

## Context

One owner runs several legal entities and wants each to sell under its own name and registration, with reports
per company and combined. ADR 0113 made separate companies separate tenants, which cannot be combined.

## Options considered

1. Companies group branches inside one tenant. 2. A company dimension on every posted table, with its own chart,
periods and numbering. 3. Separate tenants with a switcher.

## Decision

Option 1, chosen by the user.

- `legal_entities` holds further companies; `branches.entity_id` places a branch in one. A branch without one,
  and anything with no branch, belongs to the main company (`company_profile`).
- A company's GSTIN, state, name and address are used for its branches. It never falls back to the main
  company's GSTIN.
- Refused across companies: stock transfers, documents using the other company's warehouse, and settling one
  company's bill with the other's money.
- A branch with posted vouchers cannot change company; a stocked warehouse already cannot change branch.
- UPI IDs and payment gateways belong to the main company only.
- Profit and loss, trial balance and balance sheet take `by=company`.

## Consequences

- Chart of accounts, parties, items, periods, credit limits, loyalty and numbering series are shared.
- The combined figures are a plain sum: there are no inter-company eliminations.
- A shared numbering series leaves gaps in each GSTIN's sequence; give each company its own series.
- Full separation of books needs a new ADR (option 2).
