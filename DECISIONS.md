# Decision log (HRMS checklist work)

Each entry: the question, the advice (from the advisor review), what was chosen, and why. Architecture ADRs stay in `docs/adr/`.

## 2026-12-26 — Where reimbursement and advance requests live
- Question: build on the shared approvals engine, or approve inside Payroll with a permission?
- Advice: claim, approve, then a generated adjustment with a source so it cannot be paid twice; create advance instalments only when the money is paid.
- Chosen: `pr_claims` in Payroll, decided through the shared approvals inbox (so chains and reporting managers work).
- Why: managers already approve there; no second approval mechanism.

## 2026-12-26 — An adjustment raised after its month was approved
- Question: pick a month at approval, or let it carry forward?
- Advice: use the first month without an approved run.
- Chosen: generated adjustments are picked up by any later month (`month <= run month`); manual ones keep the exact month.
- Why: same effect with no lookup, and manual entry behaves as before.

## 2026-12-26 — An advance instalment bigger than the month's pay
- Chosen: it waits (largest first) on a month's run; corrections never take instalments; a final settlement takes them all.
- Why: net pay must not go negative, and a leaver has no later month.

## 2026-12-26 — Multiple legal entities (2.2)
- Question: how far to split payroll by company?
- Advice: stamp the company on the payslip, make documents and returns per company, do not split runs or journals.
- Chosen: as advised. Salary cost is posted in one journal per run, in the main company's books.
- Why: splitting the journal changes posting and reversal; the statutory documents are what carried the wrong employer.

## 2026-12-26 — Branch of a payslip prepared after a transfer
- Chosen: the branch as of the month end, undoing later transfers and promotions; a plain profile edit counts as a correction.

## 2026-12-26 — Year-end bonus top-ups
- Advice: the source id must allow a second payment when more becomes due.
- Chosen: the amount already paid is part of the id.
