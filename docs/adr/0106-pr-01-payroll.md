# ADR 0106 — PR-01: Payroll

- Status: proposed
- Alignment with boilerplate: Adopted
- Date: 2026-12-13
- Deciders: Sumit

## Context

The business needs monthly payroll: salary components with formulas, structures and revisions, statutory deductions, income tax withholding, payslips, a bank payment file, and one journal into Accounting. Employees can join, leave and rejoin (ADR 0105).

## Decision

- Module `payroll`, feature key `payroll`, table prefix `pr_`. People data is read through People's exported services; Accounting is posted through its exported services; never through entities.
- Components (earning, deduction, employer contribution) carry a formula in a small safe expression language (numbers, component codes, `+ - * /`, parentheses, `min`, `max`). Values are exact rationals; each component rounds once, at the run's rounding mode.
- Structures are templates. An employee's pay is an append-only assignment with per-component amounts and an effective date; a revision is a new assignment that records the increase.
- Statutory parameters are dated rule data (`pr_rule_packs`), planning defaults with `verified: false`. First pack: India (PF, ESI, professional tax slabs, LWF, gratuity, bonus, TDS old and new regime). A threshold crossed returns a `warnings[]` entry.
- A run is chunked, calculated into draft lines, then approved by someone other than the preparer, then locked. A run stores the `rule_snapshot` it used. Approved and locked runs are immutable; a correction is a supplementary run.
- Proration uses `activeDays` from People stints plus manual unpaid-leave days per run (attendance and leave arrive with the second People phase).
- Approving a run posts one journal to Accounting (payable ledgers per component, no per-employee ledger) and emits `payroll.run.approved`.
- Payslips render through the PDF engine. The bank payment file is a generic CSV built on demand from payslips and People bank details, never stored.
- Professional tax is state-keyed rule data (`pt.<STATE>`, West Bengal seeded); the tenant sets a default state and an assignment can override it. Slab bounds are `from` inclusive, `to` exclusive.
- Loan and advance recovery reads the `loans` module and repays through its exported service.

## Built so far

Components, structures, append-only revisions, rule packs, runs (prepare, approve, lock) and arrear or recovery adjustments, with the journal posted on approval. Payslip PDFs, the bank payment file (built in the worker) and the web screens are built too.

- **Corrections:** an approved or locked month is never edited. A supplementary run (`supplementary: true`) recalculates the chosen employees, subtracts what the month's approved runs already paid component by component, and carries only the difference, which can be negative. Its journal flips the sides for a negative amount and can be posted on a later date (`voucherDate`). A correction with no difference is refused.
- **Loan recovery:** a regular run reads each employee's active `loan_given` instalments due by the month end, withholds them (never more than the net pay) as a `LOAN_RECOVERY` deduction credited to a clearing ledger set in payroll settings, and records one `pr_loan_recoveries` row per loan. After the payroll journal commits, each row is repaid through the loans module with its own idempotency key; a failure leaves the row open, `apply-recoveries` retries it, and the run cannot be locked until every row is repaid. Setting the loan product's settlement ledger to the same clearing ledger nets the two journals to nothing.

## Consequences for the affected modules

- People: exports a bank-details read for payroll; payroll-status history decides who is paid.
- Accounting: new ledger mappings; no schema change.
- Contracts: feature key, permission keys, event names.

## Links

- ADR 0034, ADR 0104, ADR 0105, `docs/modules/PAYROLL.md`, `docs/architecture/MONEY.md`.
