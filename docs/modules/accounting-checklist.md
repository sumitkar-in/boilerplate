# Accounting: what is done and what is pending

Status on 2026-12-25, branch `feat/accounting-phase0` (pushed, no pull request). The plan is [accounting-pages-plan.md](accounting-pages-plan.md).

## Phase 0: foundations

| ID | Item | API and worker | Web screens |
|---|---|---|---|
| F-0 | Menu regrouped into the spec's sections | n/a | done |
| F-1 | Voucher drafts (ADR 0128) | done | done, checked in a browser |
| F-2 | Voucher approval | done | done, checked in a browser |
| F-3 | Attachments on drafts and vouchers | done | done, checked in a browser |
| F-4 | CSV and PDF export of reports | done | done, checked in a browser |
| F-5 | Excel export and import | done | done, checked in a browser |
| F-6 | Saved views and bulk actions | moved to after Phase 1 | |

### Checks

- [x] `main` merged (core migrations renumbered to 0032 and 0033, ADR to 0128)
- [x] `pnpm lint` (warnings only) and `pnpm build`
- [x] API unit tests (946) and end-to-end tests (616)
- [x] Worker starts
- [x] k6 draft flow, Grafana panel and module notes written
- [x] New screens walked through in a browser with two users: draft, attach, edit, submit, approve, post, export, Excel import
- [x] k6 draft flow run once (9 of 9 checks)
- [ ] Look at the Grafana panel with Prometheus running
- [ ] Member and viewer roles in the browser (covered by API tests only)

## Later phases

Not started as planned work. Many of these pages already exist in some form; the plan lists what each one still needs. Each phase needs your confirmation before it starts.

- [ ] Phase 1, ledger core: COA-1 to 3, GL-1, JV-1, VM-1, TB-1, D-1, D-2, APR-1
- [ ] Phase 2, sales, purchase, receivables, payables: REG-1, PUR-1, CN-1, AR-1, AR-2, AP-1, AG-1
- [ ] Phase 3, banking: BNK-1, BK-1, REC-1
- [ ] Phase 4, tax: GST-1 to 3, WHT-1 to 3, TXR-1 (needs adviser sign-off)
- [ ] Phase 5, statements and operations: FS-1 to 3, EXP-1, INC-1, RCR-1, FA-1, DEP-1, RPT-1
- [ ] Phase 6, management and administration: CC-1, BUD-1, BUD-2, PC-1, LA-1, RPT-2, FY-1, SET-1, AUD-1, INT-1, INT-2
- [ ] Later: multi-currency, consolidation, direct filing, bank feeds, Tally, public API

## Known limits of what is built

- Approval covers manual vouchers only. Other modules' postings, reversals, opening balances and year close are not held.
- A business with one admin cannot approve their own drafts, or turn approval off once it is on.
- An approved voucher is posted by the worker, so it appears shortly after approval.
- A draft that failed to post can be edited and submitted again.
