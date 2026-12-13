# ADR 0105 — PE-01: People core profile, identifiers and histories

- Status: proposed
- Alignment with boilerplate: Adopted
- Date: 2026-12-13
- Deciders: Sumit

## Context

`employees` holds name, contact, department and manager. HR needs an employee code, joining and leaving dates, identifiers, bank details, employment and payroll-status history. Payroll will read these later.

## Options considered

1. Widen the `employees` table. Mixes PII with the directory and blocks field-level access.
2. A separate `people` module keyed by employee id. Chosen.

## Decision

- Module `people`, feature key `people`, table prefix `hr_`. It extends `employees` by id and never copies its columns.
- `hr_profiles` (code from `core/numbering`, type, designation, branch, joining and leaving dates, active), `hr_identifiers` (PII, masked on read), `hr_employment_history` and `hr_payroll_status` (append-only), `hr_rules` (dated format patterns and statutory thresholds, planning defaults with `verified: false`).
- Identifier formats are dated rule data; the default preset is India (PAN, Aadhaar, PF, ESI). A tenant can add a preset without code.
- Identifiers and bank fields need `people:identifiers:read`; a write without `update` is 403, never silent nulling. National id and bank number are excluded from CSV export by default.
- A rehire is linked through the tax id; a duplicate returns a non-blocking `warnings[]` entry.
- Multiple entry and exit: `hr_stints` holds one row per period of employment (at most one open, never overlapping). An employee keeps one profile and one employee code across stints; the profile's joining and leaving dates mirror the latest stint. `rejoin` adds a stint and a `rehire` history entry. `activeDays(stints, from, to)` is the pure function Payroll uses to prorate a month.
- Holidays, leave, shifts and punches are a later phase.

## Consequences for the affected modules

- Employees: unchanged. Payroll reads payroll status through the exported `PeopleService`.
- Contracts: feature key, permission keys.

## Links

- ADR 0104, `docs/architecture/MONEY.md` (not involved), `core/numbering`.
