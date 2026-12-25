# ADR 0134 — PY: Commission reads sales from Retail

- Status: proposed
- Alignment with boilerplate: Adopted
- Date: 2026-12-26
- Deciders: Sumit (to accept)

## Context

Commission needs to know who sold what. Retail owns bills and returns; Payroll pays people.

## Options considered

1. Retail pushes a domain event per sale and Payroll keeps a copy.
2. Payroll reads through a service Retail exports, when commission is calculated.

## Decision

Option 2. The bill carries an optional salesperson. `SalesFactsService` returns sales before tax and returns, each
with a reference; Payroll records the references it has paid on. A return uses the rate of the sale it undoes.

## Consequences for the affected modules

- Payroll depends on Retail's exported service, and refuses commission where Retail is not enabled.
- Retail gains a salesperson column and no knowledge of rates.
- Every calculation reads all sales up to the date; move to events if that grows slow.

## Links

- [Folder structure](../FOLDER-STRUCTURE.md)
