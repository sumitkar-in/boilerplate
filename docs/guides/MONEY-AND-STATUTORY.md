# Money, Tax and Statutory Logic

1. Follow `docs/architecture/MONEY.md` (M1–M20) and the `handle-money` skill for every amount.
2. **No jurisdiction in code**: tax, payroll and accounting rules are data in dated rule packs; code implements archetypes.
3. **Presets are immutable**; tenants clone to customise. New statutory values = new dated rule-set version, never an edit.
4. **Every computed statutory figure stores the rule-set version** used (`rule_snapshot`), so it is reproducible.
5. **Golden fixtures** for every rule pack (≥ 60 payslips, ≥ 30 tax cases for broad presets) run in CI on any engine or rule change.
6. **Explainability**: every tax line and payroll line carries an explanation trail (rule ids, inputs, rounding applied).
7. **Single posting path** to the ledger; all modules post through events + `PostingService`.
8. **Maker-checker** on payroll approval, voucher posting above thresholds, tax return filing, plan price changes.
9. **Reconcile continuously**: TB = 0, sub-ledgers = control accounts, tax ledgers = tax lines, payslip totals = journal, gateway = local.
10. **Adviser sign-off** recorded in rule-pack manifests before activation for real tenants.
