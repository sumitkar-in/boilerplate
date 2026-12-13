# Money, Tax and Statutory Logic

Legend: **[now]** already true in the boilerplate · **[adopt]** introduce with the first module that needs it (CRM / Accounting / HRMS / Payroll) · **[later]** hardening backlog.

1. Follow `docs/architecture/MONEY.md` (rules M1-M20) and the `handle-money` skill for every amount. [adopt: `apps/api/src/core/money`]
2. **No jurisdiction in code**: tax slabs, payroll deductions (PF/ESI/PT/LWF/gratuity/bonus/TDS), accounting layouts and return boxes are **data** in dated rule files under `apps/api/src/modules/<module>/rules/`; code implements archetypes. [adopt]
3. **Presets are immutable**; tenants clone to customise. New statutory values = a new dated version, never an edit (`skills/add-jurisdiction-rule-pack`, `add-tax-type`, `add-statutory-component`).
4. **Every computed statutory figure stores the rule version used** (e.g. `rule_snapshot` on a payroll run, tax line) so it can be reproduced.
5. **Golden fixtures** for every rule set (payslips, tax cases, statements) run in CI on any engine or rule change; diffs printed in minor units.
6. **Explainability**: each tax line and payroll line carries an explanation trail (rule id, inputs, rounding applied).
7. **Single posting path** to the ledger: Payroll, CRM invoices, assets and tax all post through events + `PostingService`; nobody writes voucher tables directly (`skills/post-voucher`).
8. **Maker-checker** on payroll approval, voucher posting above a threshold, period lock and tax return filing; each has its own permission.
9. **Reconcile continuously**: trial balance = 0, sub-ledgers = control accounts, tax ledgers = tax lines, payslip totals = payroll journal.
10. **Adviser sign-off** recorded in the rule manifest before a preset is enabled for real tenants. Preset values (India GST/PF/ESI/PT/TDS) are planning defaults until a qualified adviser confirms them against current notifications.
