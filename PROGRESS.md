# Progress

Source lists: the visitor management request, then `docs/modules/hrms-checklist.md` (phases H0 to H9).
One task at a time: implement, test, tick, commit. Nothing is pushed or deployed.

## Accounting checklist (`docs/modules/accounting-checklist.md`)

One PR per row (split if large), in this order. Acceptance for each item is the plan's "Done when" as an e2e test.
The plan asks for confirmation per phase; the later "do not stop to ask" instruction overrides it, so its
recommendations and proposed layouts are used.

- [x] 1b. APR-1: stand-in approvers and department condition (ADR 0142, tenant migration 0015)
- [x] 1. SET-1, VM-1, APR-1 (page): migration `accounting/0045`, settings and approvals screens checked in a browser. New draft kinds move to the items that add their documents.
- [x] 2. COA-3, TB-1, FS-1, FS-2, FS-3: migration `accounting/0046`; checked in a browser.
- [x] 3. REG-1, PUR-1, CN-1 (link, cap, settlement): migration `accounting/0047`; checked in a browser
- [x] 3b. CN-1 approval: notes through voucher drafts with a document payload (shared with EXP-1 and INC-1, do it with row 7)
- [x] 4a. AR-1, AP-1 views and AG-1: built and checked in a browser
- [x] 4b. Receipt or payment from the row
- [x] 4c. Draft document payload, note approval (3b) and AR-2 write-off
- [x] 4e. AR-2 bad debt provision and overdue reminders (reminders tested as logic only, no mail sent)
- [x] 4d. AP-1 payment batch (ADR 0139, maker and checker, generic bank CSV)
- [x] 5. BNK-1, BK-1, REC-1
- [x] 5a. REC-1 suggested matches and voucher from a statement line
- [x] 5b. REC-1 unmatched export, duplicate report, XLSX upload
- [x] 5c. BK-1 daily closing and cheque details; BNK-1 cash balances
- [x] 5d. BNK-1 contra shortcuts and bank branch name
- [x] 6. D-1, D-2
- [x] 6b. Dashboard: GST to pay, profit series, quick create, month export, widget choice
- [x] 6e. Dashboard filters carried into drill-downs; branch-limited equality test
- [x] 6c. Bank match window setting; dashboard starts from the fiscal year
- [x] 6d. Browser pass over every accounting page as owner, member and viewer (member and viewer reading only; many pages with little or no data); fixed missing menu labels, the dashboard branch filter and a link label. As owner also: GST overview and GSTR-2B with a GSTIN, asset history, a depreciation run waiting for approval, and the advance, refund, recurring, budget and payment batch dialogs (opened, not all submitted)
  - Seen, not changed: the books' fiscal year starts in January by default (`ac_settings`, ADR 0099; changeable on the Periods page) while default voucher series start in April; a tenant without `bpql` gets two error toasts on module pages
- [x] 7a. EXP-1, INC-1 (search and expense reports pending; pages not browser-checked)
- [x] 7b. RCR-1 (schedule editing and failure mails pending)
- [x] 7c. PC-1 (custodian choice, float edit and count history screens pending)
- [x] 8. CC-1, BUD-1, BUD-2 (partial: templates not yet applied in voucher entry; no alert notifications)
- [x] 7d. Expense and income: search and date range on the lists (expense by account is the profit and loss; no separate report)
- [x] 7e. Recurring: edit a schedule, mail on failure, pause when the creator may no longer post
- [x] 7f. Petty cash: float edit, close and reopen, count history
- [x] 7g. Petty cash: custodian chooser (administrators; validated as a member)
- [x] 8a. CC-1 split at entry, default centre per ledger (browser check pending)
- [x] 8b. Budgets: edit draft, centre and branch on screen, CSV export
- [x] 8c. Budgets: overspend mail from the daily job (accounting migration 0064)
- [x] 9a. DEP-1 preview and reversal
- [x] 9b. DEP-1: approval of a run (assets migration 0005), per-asset schedule API
- [x] 9e. DEP-1: schedule shown in the asset history dialog
- [x] 9c. FA-1: transfer, maintenance, impairment, register CSV (assets migration 0006)
- [ ] 9f. FA-1 revaluation and inter-branch transfer — needs an ADR and an adviser
- [x] 9d. LA-1: advances view over party ledgers with ageing (adjust and refund use existing screens)
- [x] 10a. GST-2 CSV/XLSX import and matching (portal JSON blocked: no official schema)
- [x] 10b. GST-2 input credit reversal and reclaim (ADR 0141 proposed; not yet in GSTR-3B)
- [x] 10c. GST-1 overview and GST-3 set-off, payment, filing status (rules unverified)
- [x] 11a. PAN, lower-rate certificates, challans, quarterly data, TXR-1 links
- [x] 11b. TDS on a supplier advance, not deducted again on the later bill (accounting migration 0065)
- [x] 12a. FY-1 pre-close checks
- [x] 12b. FY-1: year list, lock buttons, checks, audit link
- [x] 12c. AUD-1 view, INT-1 set-up gaps, INT-2 retry
- [x] 12d. INT-1 per-module set-up gaps, unposted entries
- [ ] 12e. AUD-1 before and after values — core change, needs a privacy review
- [x] 13a. RPT-1 directory (ratios and typed register views not built)
- [x] 13. RPT-2: scheduled report mail (accounting migration 0066)
- [x] 13c. RPT-1 registers and ratios
- [x] 13b. Saved views of report filters
- [ ] 13d. RPT-2: grouping and column choice on report screens (not built)
- [x] 14a. k6 report flow added and run; accounting Grafana dashboard already existed, its queries checked against Prometheus
- [x] 14. Member and viewer roles opened every page; Grafana UI could not be started here (see checklist)
- [x] 15. Multi-currency and consolidation assessed: what ADR 0125 and 0129 allow is built; the rest is recorded as excluded

### Blocked
- Bank feeds and direct tax filing need outside providers.

### Needs my approval
- ADR 0141 (input tax credit) is still proposed; ADR 0142 (stand-in approvers) was accepted by this work and is open to your review.
- Adviser sign-off: GST set-off order, interest and late fees, GSTR-3B box mapping for credit reversals, TDS rates and TDS on advances.
- Needs a provider or credentials: bank feeds, direct tax filing, the portal's GSTR-2B JSON.
- Needs a new ADR if wanted: inter-company eliminations, revaluation and moves between branches of fixed assets, before and after values in the audit view.
- Deleting local test data: tenants `accui` and `esscheck*`; the `boilerplate-ess` worktree and merged branches.


## Attendance management (checklist section 5)

### Checklist
- [x] Terminal register, enrolments, unmatched reads, log upload (5.3, 5.4, 5.11)
- [x] Local collector for terminal pushes (25.1, 25.4, 25.5)
- [x] Devices screen
- [x] Fixed: the API's CORS list had no PUT, so a browser on another origin could not save through PUT routes
- [ ] Next: the accounting checklist (`docs/modules/accounting-checklist.md`)

### Blocked
- No terminal hardware: the push and file formats are tested against a simulation only.

### Needs my approval
- Accept ADR 0118 (HR-06) and have it reviewed legally before biometrics are enabled.
- A public endpoint that terminals call directly, if running the collector on site is not wanted.

### Not in this section, still open
- Mobile attendance: 26.5 and 26.6 (location needs `expo-location`), 26.7, 26.9 (correction requests), 26.17 (offline).

## Visitor management

- [x] V1 API: pre-register, check-in, check-out, cancel, badges, host, arrival email
- [x] V2 Web and mobile screens (type-check, lint, web build; mobile type-check only, not run on a device)

## HRMS (docs/modules/hrms-checklist.md)

539 of 585 items were not built when this work started. Tasks are added here as each phase is broken down.

### H0 Foundations

- [x] H0.1 Employee-to-user link (gap G1): `hr_user_links` in People, admin link route, `GET /people/me`
- [x] H0.2 PII encryption at rest for identifiers (gap G2; 24.18). 1.22/1.23 stay open: bank-change approval and a UAN field are not built

### H1 People

- [x] H1.1 Designation and grade masters, assignable on HR profiles (1.10, 1.11, 2.5; 2.6 has grades only, no job roles)
- [x] H1.2 Probation and confirmation (1.14, 1.15, 4.19): setting, extension, confirm, `probationDueBy` filter
- [x] H1.3 Personal fields, current and permanent address, emergency and family contacts (1.3, 1.4, 1.6, 1.21); admin-only `people:personal` permission
- [x] H1.4 Employee documents with expiry dates (1.5, 1.19). Expiry reminders (18.18) not built

### H1b People extras (not started: education, experience, org chart, cost centres, business units, teams, transfers, legal entities)

### H2 Holidays and leave

- [x] H2.1 Holiday calendar, weekly offs, leave year (5.24, 10.21, 7.32)
- [x] H2.2 Leave types, balance ledger, apply, cancel, approve (7.1, 7.15, 7.21, 7.22, 7.25-7.28, 7.31, 10.9-10.11, 11.3)

## Decisions

- Commits skip the pre-commit hook (`--no-verify`), as requested. Lint, unit and e2e tests are run by hand per task; `pnpm audit` is not being run per commit.
- Design decisions are reviewed with the advisor (available from the second run) and recorded here.
- ADRs 0114 to 0120 are still marked proposed; they are followed as written and not re-marked.
- The per-phase confirmation in CLAUDE.md is waived by the instruction not to stop for minor choices.
- Visitors: extended the existing table (no new model). Badge prefix and padding come from env config. Status, times and badge numbers are server-set only.
- Visitors: delete is left as before (permission `modules:delete`); closed visits cannot be edited.
- e2e runs use throwaway local containers `bp-e2e-pg` (5432) and `bp-e2e-redis` (6390).
- H0.2: writing identifiers now needs `HR_PII_KEYS` and `HR_PII_INDEX_KEY`; without them the API answers 503. Existing tenants should run `POST /people/identifiers/seal` once after the keys are set.
- H0.1 (reworked to ADR 0114): no login is ever linked automatically; an administrator uses `PUT /people/profiles/:employeeId/user-link`.
- H1.3/H1.4: personal data and documents use their own permissions (`people:personal:*`, `people:documents:*`), admin-only by default. Document files are stored unencrypted by the app; use storage-level encryption.
- H2: a new `leave` module (as the checklist assigns), no ADR written yet for the boundary. Leave is counted in whole half-days. Half days are one date only; a request may not cross a leave year. Approval is by the reporting manager or a `leave:*` administrator, never one's own. No presets are seeded.
- Browser pass (25 Dec 2026, owner and member): visitor check-in, check-out and pre-register; linking a login; applying and approving leave. It found and fixed hidden visit actions and a Setup tab shown to members. HR documents, masters and leave setup forms were not clicked through.

- H2 browser pass (owner and member): presets, policy, encashment, comp-off claim and approval, calendar, reports. A local tenant needs `scripts/database/migrate-module.js leave` to pick up the new leave migrations.
- H3.1: attendance requires People and Leave (there is no feature-dependency mechanism; enable all three). Shift precedence is employee, department, branch, default, then the latest start.
- Capture controls: a location is used and kept only when the company turns capture on and the person has agreed; purged by the nightly job. Device batches are imported by a signed-in caller; there is no public device route. No biometric template is stored.
- H5 overtime pricing: wage (components tagged basic, unprorated) over divisorDays x hoursPerDay, multiplier per day type, in the dated `overtime` rule (unverified). It does not move PF, ESI or the professional-tax base; an adviser must confirm. It posts to the wage component's ledgers. Overtime and arrears are taxed once, not annualised. Existing tenants must run "install rules" again to get the rule.
- H5 shift allowance: dated rule `shift_allowance` = {perDayMinor: {shiftId: amount}}; no default, no screen yet.
- H5 wage pay: daily = days present, on approved leave that is paid, or with an accepted missing punch (weekly offs and holidays are not paid); hourly = worked time less time beyond the shift. Needs a locked month. An adviser must confirm holiday pay for wage workers.
- H5 encashment: valued at the full wage over divisorDays (dated rule, unverified) and paid once, keyed by the leave ledger entry.
- H5 corrections: each payslip line records its source (component, computed, one-off) and each payslip its one-off taxable pay, so a supplementary run nets the first two and never repays or untaxes the third. Bonus payout clears the accrued payable before expensing. ESI counts overtime for contribution but not coverage (secondary sources; unverified).
- H5 hold and release: a hold starts after approval (a draft is replaced on every prepare). The journal still posts the full net as payable; releasing lets one batch file pay it. Each payslip goes into one bank file only (`pr_payment_items`); a failed or expired file is rebuilt from its batch.
- H5 structure defaults: dated per grade or department, grade first; they only prefill the pay form.
- H5 back-dating: saving pay dated in an earlier month prepares a draft correction for the oldest month that differs; later months wait until it is approved.
- H5 PF split: adding an `eps_employer` component makes `pf_employer` the employer total less pension; EDLI and admin are their own components, rates in the dated `eps` rule (unverified; run "install rules" again). Not handled: members excluded from the pension scheme, and the establishment minimum admin charge.
- H5: overtime is paid only when asked for and approved (request kind `overtime`); locking refuses days with unrequested overtime unless told to leave it unpaid.
- H3 review fixes: one definition of which dates a leave request takes; unpaid leave is stored per day and the month summary uses days only; leave cannot change in a locked month; a payroll draft older than the lock cannot be approved; device punch ids are per device.
- Phase order after H3 is H5, H1b, H4, H6, H7, H8, H9. Public careers pages, candidate links and webhooks need the user's sign-off before they are built.
- A locked month is never recalculated and takes no punches or requests; it can be reopened with a reason that is kept. Locking refuses waiting requests, and missing punches unless accepted (they are then paid).
- With Attendance on, payroll refuses to prepare an unlocked month and reads unpaid days only from the lock; Leave is not added on top. Overtime is snapshotted but not yet priced.
- A rostered day overrides assignments and the company weekly off, for attendance and for counting leave.
- Attendance days: punches pair up as in and out whatever their source; a day with no shift, before the tracking start date or outside employment is not judged. The unpunched part of a shift break is taken off without pushing a stay below the half day.
- Attendance (H3) builds to ADR 0118 while it is still only proposed: off by default, consent recorded, no biometric templates.
- H2.3: a policy starts on its effective date and never back-fills; monthly leave posts at the start of the month, so a leaving date recorded later does not claw it back. Only people with an HR profile accrue. A negative balance is neither carried nor cleared at year end.
- A1: the engine publishes `approvals.request.decided`; the owning module applies it in the worker, so a record shows its old status for a moment. The inbox is immediately correct. The person who files a request can never decide it, even when filing for someone else.

- An approval reaches the leave record at the worker's next sweep (`EVENTS_RELAY_SWEEP_MS`, 30 s by default), so it reads Pending until then.
- `main` already holds parts of this work, so released migrations are never edited; upgrades go in new files.
- Seen, not from this work: the dashboard calls BPQL and retail reports for tenants without them (403, 500); `scripts/database/create-tenant.js` cannot resolve `bcrypt` from the repo root.

## Review fixes (advisor)

- [x] R1 Link per ADR 0114; only member administrators set reporting managers (API and CSV); provisioning no longer changes an existing role; employees with HR records cannot be deleted
- [x] R2 Leave role grants for existing tenants (core 0026); rejoin clears probation; dates follow the tenant time zone in People and Leave (org company profile still uses UTC)
- [x] R3 Leave tables are `hr_*`; amounts in thousandths of a day; accrual, carry-forward, expiry and encashment entry kinds with a once-per-period key
- [x] R4 `hr_employee_documents` with its own, audited download right (ADR 0117); `hrms` web folder and contracts removed (ADR 0119); worker boots. ADR 0105 HR-01 marked superseded

## Final settlement (8.27, 9.26, 19.15, 19.17), design agreed with the advisor, in progress

Done: settlement run (one per stint, double-pay guards, all open adjustments, loan payoff capped at net with shortfall kept on the loan); gratuity (not taken for loans; no waiver for death or disablement; anything ex gratia is entered as an arrear); exit leave encashment (all of each type that can be encashed, paid only by the settlement, taken back if the leaving date moves; taxed in full, the exemption is not applied).

Settlement rules chosen: it takes the person out of other drafts; a moved leaving date never repays gratuity; unpaid exit leave is taken back and recorded again on every prepare; a yearly leave grant counts only as far as earned; every earlier payroll month must be paid first.

A per-person attendance lock (`POST /attendance/periods/:month/people/:employeeId`) freezes a leaver's days, punches, requests and leave up to their last day; the month's lock keeps that snapshot while the leaving date stands, and drops it if the exit was cancelled or moved. It can be reopened for one person with a reason.

The settlement run shows the date pay is due (`settlement_deadline` rule, unverified, calendar days).

Left: notice-period calculation (19.16), gratuity on death or disablement and for daily or hourly pay, the tax exemption on leave paid out at exit.

- Run kind `settlement`: one person, one per employment stint; an ordinary payslip, so holds and bank files work. No approved regular run needed; nets what was already paid for the month.
- No double pay either way: regular prepare skips a settled person; approval refuses if another run paid them since the draft, or the leaving date changed; earlier months must be approved first.
- A per-person attendance lock up to the leaving date, kept by the later company lock.
- Leave: an idempotent exit encashment in Leave's service, reversed if the exit is cancelled.
- Gratuity from the person's approved lines, never the ledger balance; loans by payoff figure capped at net; all unapplied adjustments; negative net posts as owed by the employee.
- Check current law first: settlement deadline, gratuity service and cap, tax-exempt limits. Dated, unverified rules.
- Before ECR (9.7): whole-rupee rounding and pension-scheme exclusion.

## Remaining tasks (generated from the checklist, in build order)

Each line lists the checklist items still open in that area; an item is ticked in the checklist only when it is really built.

### Approval engine first (ADR 0116)

- [x] A1 `core/approvals`: versioned chains, approver rules, conditions, append-only actions, no self-approval (21.1-21.6, 21.17)
- [x] A2 Move leave onto it; reminders and escalation (21.7, 21.13-21.15, 7.29)

### H2

- [x] H2 §7 Leave: 7.2-12, 7.16-18, 7.20, 7.23-24, 7.29-30
- [ ] H2.6 Leave leftovers: optional/restricted holiday claims (7.13, 7.14), team conflict warning (7.31), report export (7.33), encashment priced into payroll (7.19, 19.11)
- [ ] H3 also covers 7.34 (attendance adjusted from approved leave)
- [x] H2 §11 Manager self-service: 11.2
- [x] H2 §26 Mobile: 26.8

### H3

- [x] H3.2 punches and day calculation: 5.1-2, 5.9, 5.12-23, 5.25-28, 7.34, 10.13, 11.4, 6.3, 6.20
- [x] H3.3 regularisation and duty requests (5.20, 5.29-33)
- [x] H3.6 IP, punch code, geofence, consent, device intake (5.6-7, 5.10; 5.3-4, 5.8, 5.11, 25.x partial)
- [x] H3.7 dashboard, reports, trail, mobile punch (5.35-38, 26.4)
- [ ] H3 left partial, needs vendors or new dependencies: vendor device connectors (ZKTeco, eSSL, face, RFID), QR image and camera scan, mobile location (expo-location), face verification (26.7), device CSV import in the worker, shortage notifications (6.23)
- [x] H3.1 shifts and assignments: 6.1, 6.4-10, 6.16
- [x] H3.4 period lock and payroll feed (7.34, 8.21)
- [x] H3.5 rotations, rosters, swaps, shortages: 6.2, 6.11-15, 6.17-18, 6.21-23
- [ ] H3 §10 Self-service: 10.13
- [ ] H3 §11 Manager self-service: 11.4
- [ ] H3 §25 Integrations: 25.1, 25.4-6
- [ ] H3 §26 Mobile: 26.4-7

### H5

- [x] H5 §6 Shifts and rosters: 6.19
- [x] H5 §8 Payroll: all rows ticked in the checklist
- [ ] H5 §9 Statutory: 9.4-8, 9.10, 9.12, 9.16-24, 9.26-33
- [ ] H5 §12 Expenses: 12.17
- [ ] H5 §19 Exit and settlement: 19.15, 19.17
- [ ] H5 §22 Reports: 22.15

### H4

- [ ] H4 §10 Self-service: 10.2-8, 10.12, 10.14-18, 10.22-28
- [ ] H4 §11 Manager self-service: 11.1, 11.5-15

### H6

- [ ] H6 §10 Self-service: 10.19-20
- [ ] H6 §12 Expenses: 12.1-16, 12.18
- [ ] H6 §13 Loans and advances: 13.2-4, 13.11-14
- [ ] H6 §26 Mobile: 26.11

### H1b

- [ ] H1b §1 Employee records: 1.7-9, 1.13, 1.16-17, 1.24-25
- [ ] H1b §2 Organisation structure: 2.1-2, 2.8-15
- [ ] H1b §4 Onboarding: 4.16
- [ ] H1b §17 Assets: 17.1
- [ ] H1b §23 Multi-company and branch: 23.2

### H1

- [ ] H1 §2 Organisation structure: 2.6
- [ ] H1 §18 Documents and letters: 18.18

### H0

- [ ] H0 §1 Employee records: 1.22-23
- [ ] H0 §4 Onboarding: 4.6-7
- [ ] H0 §24 Security and access: 24.18

### H7

- [ ] H7 §3 Recruitment: 3.1-20
- [ ] H7 §4 Onboarding: 4.1-5, 4.8-15, 4.17-18, 4.20
- [ ] H7 §14 Performance: 14.1-19
- [ ] H7 §15 Learning: 15.1-16
- [ ] H7 §17 Assets: 17.15
- [ ] H7 §18 Documents and letters: 18.4-5, 18.11-12, 18.17
- [ ] H7 §19 Exit and settlement: 19.1-10, 19.12-14, 19.16, 19.18-22
- [ ] H7 §25 Integrations: 25.15

### H8

- [ ] H8 §16 Communication: 16.1-4, 16.6-7, 16.9-14, 16.17
- [ ] H8 §17 Assets: 17.2-8, 17.10-14
- [ ] H8 §18 Documents and letters: 18.1-3, 18.6-10, 18.13-16, 18.19
- [ ] H8 §20 Helpdesk: 20.1-16
- [ ] H8 §21 Workflows: 21.1-17
- [ ] H8 §22 Reports: 22.1-14, 22.17-29
- [ ] H8 §23 Multi-company and branch: 23.1, 23.3, 23.5-15
- [ ] H8 §24 Security and access: 24.2-11, 24.13-17, 24.19-21

### H9

- [ ] H9 §16 Communication: 16.16, 16.18
- [ ] H9 §25 Integrations: 25.2-3, 25.7-8, 25.10-14, 25.16-18
- [ ] H9 §26 Mobile: 26.1-3, 26.9-10, 26.12-17
- [ ] H9 §27 AI: 27.1-17

## Payroll rows after final settlement (2026-12-25)

- [x] 9.8 ESI contribution periods. Cover is judged on the full month's wage, and on contributions net of corrections. Tenants must run Payroll > install rules to get `esi_period`; preparing with ESI refuses until they do.
- [x] 9.4 Pension scheme exclusion on the pay assignment.
- [x] 9.6 UAN identifier.
- [ ] 8.37 All payslips as PDF files of up to 50 each. Sending them to employees is not built.

Next: 9.7 ECR (needs EPF, EPS and EDLI wages stored on the payslip; take the layout from EPFO's current specification), then 8.39 audit events, then 9.16-9.24 (check the Income-tax Act 2025 mapping first).

## Provident fund wage ceiling, 17 September 2026

- [x] Ceiling 25,000 from 2026-09-17 as new dated rows (PIB releases; EDLI ceiling from secondary sources only). Unverified.
- September 2026: each part capped on its own share of employed days. Official circular pages returned 403, so this rests on secondary sources.
- Existing tenants must run install rules again; payslips warn `RULES_OUTDATED` until they do. Months approved under the old ceiling need correction runs.
- Membership is still decided by the salary structure: people newly covered (15,000 to 25,000) must be given the provident fund components.

## ECR (9.7)

- [x] Text file from the month's approved runs: `#~#`, 11 fields, whole rupees, from published descriptions of EPFO's layout. Unverified until a file passes the portal.
- Contributions are rounded to the rupee by the `pf_rounding` rule (install payroll rules on existing tenants). Payslips keep the EPF, EPS and EDLI wages; months prepared before that cannot be filed.
- Not built: arrear (A-ECR) returns, revised returns, the establishment minimum administration charge.

## Tax declarations (9.16, 9.18-9.21) and payslips to employees (8.37), 2026-12-25

- [x] Declaration, verification and reopening; deductions applied in TDS; corrections reuse the first tax basis
- [x] My payslips, my tax and verification screens; email when a payslip is ready
- [x] 9.17 proof documents (kept as employee documents, category tax_proof)
- Decisions: from the tenant's cut-off month (Settings) only approved amounts count; a verified declaration counts only what was approved. A correction keeps the regime, deductions and earlier-employer figures of the month's first approved slip. A salary hold delays payment, not the payslip.
- Deduction rules are dated rows, unverified: the Income-tax Act 2025 section labels and the 2026 metro city list come from secondary sources. Existing tenants must install the payroll rules. Migration 0015 tags installed HRA components.
- The new screens have not been tried in a browser.
- Fixed: an earning can no longer be saved outside gross pay, which left the journal unbalanced. Payslips keep the regime used and the deductions by section; payslip emails are one worker job per run; a tax proof is removed only from its declaration.

## Quarterly salary tax figures (9.24), 2026-12-25

- [x] Deposits, month allocation, employer TAN and PAN, export from the worker, screen
- Decisions: a month's regular run counts in its month; a correction or settlement counts when approved, so a filed quarter does not change. Export refuses unless deposits equal tax withheld month by month. CSV of figures, not the portal format.
- Form 138 / section 392 and due dates come from secondary sources (dated rule `tds_return`).

## Perquisites and the yearly statement (9.22, 9.23), 2026-12-25

- [x] Perquisite records, tax without pay, statement PDF, screens
- [ ] Official certificate and prescribed perquisite layout: left Partial (the certificate comes from the tax portal)
- Decisions: the value is typed by the administrator, not valued by rules; it is taxed once in its month, not projected. It cannot be removed once that month is approved.

## Browser pass over the payroll screens, 2026-12-25

- [x] As an employee: payslip and statement download, declare, add a proof. As admin: read proofs, verify, reopen, add a perquisite and a deposit, run page.
- Found and fixed: inline data loaders refetched in an endless loop (11 places, including the run page); dialogs wiped typed values when their parent redrew (shared `SchemaFormModal`); dropdowns without a blank choice looked filled but were empty.
- The same blank-choice pattern may exist in older dialogs outside payroll; not checked.

## Core HRMS (section 1), from 2026-12-25

- [x] 1.7, 1.8, 1.25: qualifications, earlier jobs and HR notes (migration 0014). Notes have their own permission (`people:notes`), which only admins hold.
- [x] 1.23: already built (UAN is its own kind, values sealed). Tenants with values stored before encryption must run `POST /people/identifiers/seal` once.
- [x] 1.13, 1.9, 1.16, 1.17: work time, transfers and promotions, status, history (migration 0015). Decisions:
  - Work time is its own column, so contractors can be part time and probation still follows the employment type.
  - Department and manager edits made on the employee screen are written to the HR history too.
  - A transfer does not change pay. Approved payslips keep the branch and department they were computed with; a draft run of an earlier month computed after a transfer uses the new ones.
  - Suspension is recorded and shown, and does not change pay. Stopping or reducing pay is still done in payroll.
  - The reason for a change is kept with the change, not in the history, which members can read.
  - Due changes are applied hourly by the worker (`PEOPLE_JOB_CHANGES_CRON`).
- After review: only the requester may add to a waiting bank change; suspension shows only to those with `people:suspensions`; imports record department and manager changes. Branch and department are only labels on payslips (cost breakdowns), so a run computed after a transfer files the earlier month under the new one.
- [x] 1.22: a replacement bank account or code waits for approval (migration 0016). Decisions:
  - The first entry applies directly; only a replacement waits. Account and code changed together become one request.
  - Without an approval chain, any admin other than the requester and the employee decides, not the line manager.
  - A company with a single admin cannot replace bank details until it adds a second one.
  - Payroll pays to the current details until approval.
- [x] 1.24: "My assets" with confirmation of receipt (assets migration 0003). A new hand-over needs confirming again; moving an asset between places does not. Self-service needs People turned on. Section 1 is complete.

## Organisation structure (section 2), 2026-12-25

- [x] 2.1, 2.6, 2.8 to 2.15 (people migrations 0017, 0018). 2.2 stays partial: payroll documents use the main company's employer details.
- Cost centres are Accounting's; People keeps only the id and needs Accounting on.
- A person's company is derived from their branch, so the two cannot disagree.
- Branch limits apply to People and Employees screens. Holders of `org:*` (admins) are never limited, someone with no branch is hidden from limited users, and a limited user cannot import CSV.
- Teams give no approval or access rights.

## Attendance, shift, leave and payroll open rows, 2026-12-25

- [x] 5.38: audit screen (administrators). A month with approved payroll cannot be reopened; corrections are payroll adjustments. One person's freeze is still reopened through the API only.
- [x] 6.19: shift allowance screen on Payroll settings; amounts are in minor units like other payroll forms.
- [x] 6.23: shortage emails go out from the nightly attendance sweep (attendance migration 0012); no addresses means no alerts.
- [x] 7.13, 7.14: one claim flow for optional and restricted holidays (leave migration 0005, quota 2 by default). A claim can be withdrawn until the day.
- [x] 7.31, 7.33: conflict warning lists names and dates only; leave balances export through the worker.
- [x] 5.8: QR is a link scanned with the phone camera; signing in on the way keeps the link. A code that expires while signing in must be scanned again. 5.3, 5.4 and 5.11 stay partial until device models are known.
- [x] 5.34: check-ins are button presses during approved outdoor duty (attendance migration 0013); there is deliberately no location trail.
- [x] 8.28, 8.30: claims live in Payroll (`pr_claims`, migration 0020) and use the shared approvals engine. Generated adjustments carry a source (paid once) and roll forward past an approved month. Advance instalments that would make net pay negative wait; a final settlement takes them all.
- [x] 8.17: no minimum-days or minimum-bonus rule is applied; the dated `bonus` rule only has eligibility ceiling, calculation ceiling and rate.
- [x] 2.2, 23.2: `pr_payslips.entity_id` (payroll 0021) is stamped at preparation from the branch as of the month end (later transfers are undone, plain edits are not). Further companies keep TAN in `pr_company_tax`, PAN on the company. Run journals are not split by company.
- [x] Review fixes: a bonus top-up is no longer dropped; correction runs leave advance instalments alone; claim amounts are typed as money.

## Weekly pay (8.2)
- [x] Weekly frequency on daily and hourly assignments
- [x] Prepare and pay a finished week; recovery split by month
- [x] Stale draft runs cannot be approved; paid months refuse weekly pay; settlements take the recovery
- Choices: 80% of the wage earned by default; components that are not cut by time worked wait for the month.

## Commission (8.18)
- [x] Salesperson on the retail bill (kept when a bill is issued again)
- [x] Dated `commission` rule `{ rateBp }`; no preset, so nothing is earned until a rate is set
- [x] Commission page: preview, set rate, add to a month's pay
- Choices: a returned document reduces the next calculation; if returns outweigh new sales nothing is deducted from pay, the documents stay uncounted until sales cover them. A sale queued offline keeps its salesperson, since the queued request carries it. A held bill does not keep its salesperson; it is chosen again when the bill is resumed.

## Needs my approval
- Blocked rows that need accounts or credentials from you: WhatsApp (16.16, 25.7), SMS (16.18, 25.8), bank payout and payment gateway (25.12, 25.14), single sign-on (24.13), certified e-signature (4.12, 18.17, 25.15).
- A public route for the career portal (3.3).

## Employee Self-Service (checklist section 10)

### Checklist
- [x] 1. My profile: personal, contact, bank with approval, documents (10.3-10.6, 10.23); mark built payslip/tax items (10.14-10.18)
- [x] 2. My attendance: punch history and shift (10.8, 10.22)
- [x] 3. Helpdesk module: HR requests, grievances, feedback (10.24, 10.25, 10.28)
- [x] 4. Announcements and policy link (10.26, 10.27)
- [x] 5. Mobile self-service (10.2)

### Blocked
- 10.19 and 10.20: were blocked on `feat/hrms-org`; merged into `main` by that session, now ticked.

### Needs my approval
- Replying to the other local session ("Visitor management flow"): its message gave migration numbers and overlapping files. Nothing sent since the working rules arrived.
- Removing the `boilerplate-ess` worktree and feature branches (deletion).
- Removing the local test tenants `esscheck` and `esscheck2` (deletion).
- Local test database only: running `scripts/database/enable_feature.js` (it ignores its arguments) enabled `visitors` for every tenant there. Not undone.

### Not verified
- Mobile screens: type-checked and bundled, never run on a device or simulator.
- My pay, My tax and My claims were seen only empty in the browser.

## Tasks and work management (docs/modules/tasks-checklist.md)

Row marks and notes live in the checklist; this is the order of work and what stands in the way.

### Work queue
- [x] Statuses, transitions, WIP limits, history (4.1, 4.2, 4.4)
- [x] Private projects (12.1, project level)
- [x] Fields, reminders, clone/move/archive, checklists, hierarchy (1.1 to 1.6)
- [x] Milestones, releases, sections, components, categories, folders (1.9, 2.3, 5.5)
- [x] Templates and repeating tasks (1.7, 2.2)
- [x] Calendar, timeline, Gantt, roadmap, My Tasks, grouping, shared views (3.1 to 3.4, 5.4, 9.3)
- [x] Review fixes, and tests for rows ticked from the code survey (5.3, 6.3, 8.2, 12.4)
- [x] Access: task-level restriction and one visibility rule (12.1)
- [x] Access: user groups with project roles (part of 2.1, 12.3)
- [x] Access: cross-project tasks (2.6)
- [x] Access: guests (6.6)
- [x] Notifications: inbox and preferences (7.2, 7.4; 7.1 in app and email)
- [x] Notifications: digests (7.3)
- [x] Workflow: approvals (4.3)
- [x] Workflow: automation rules and escalation (4.5, 4.6)
- [x] Timers, billable time and timesheets (8.1, 8.3, 8.4)
- [x] Tasks 2.5: project status updates and health.
- [x] Tasks 6.2 and 9.4: attachment previews and keyboard shortcuts.
- [x] Tasks 9.1 and 9.2: search across projects and query language.
- [x] Tasks 13.3: JSON import and export.
- [x] Tasks 13.6 (dates): overdue and repeats follow the tenant time zone; languages other than English still missing.
- [x] Tasks 5.1: ranked product backlog.
- [x] Tasks 2.1: portfolios.
- [x] Tasks 5.7: baselines and critical path.
- [x] Tasks 5.6: capacity and workload.
- [x] Tasks 1.4: formatted task descriptions.
- [x] Tasks 6.5: documents linked to tasks.
- [x] Tasks 14.3 and 14.5: suggestions and duplicate warning (rule based).
- [x] Tasks 14.4: tasks at risk (rule based).
- [ ] Proofing on files (6.4)
- [x] Tasks 10.5: goals with key results.
- [x] Tasks 10.6: scheduled exports.
- [x] Tasks 10.1: dashboard widgets for your own work.
- [x] Tasks 11.3: request queue and triage.
- [x] Tasks 11.1: request forms, internal and public.
- [x] Tasks 11.4: request targets and missed-target notices.
- [x] Tasks 12.3: SCIM 2.0 users and groups; last-owner protection on member removal.
- [ ] Intake and platform (12.5, 13.2, 13.5)
- [ ] AI with a model (14.1, 14.2)

### Blocked
- 12.2 single sign-on: needs an identity provider account.
- 12.6 tenant billing: paid service, needs a payment provider account.
- 7.1 mobile push, 13.2 chat/calendar/code repository apps, 11.2 inbound email: need accounts and keys.
- Section 14 with a live model: needs an LLM key.

### Needs my approval
- Removing the two Docker containers started for testing (`claude_clean_pg`, `claude_clean_redis`).
- Already approved: the five public routes (11.1, 11.2, 12.2, 12.3, 13.2).

## Weekly pay completion (8.2)

- [x] Reverse a wrongly paid week and work it out again
- [x] Bank file for paid weeks, built in the worker
- [x] Weekly wage slip
- [x] Pay chosen people only
- [x] Weekly pay ADR renumbered to 0136

A bank file is made per ledger the wages left from, so cash payments stay out of it. Weeks paid before this change have no ledger recorded and are not offered a file.

## Pending rows ("complete all pending")

- [x] 9.28, 9.29 minimum wage configuration and payslip warning
- [x] Reconciled rows already built by the helpdesk work: 16.1, 16.3, 16.4, 20.1, 20.2, 20.6, 20.9, 20.11, 20.12, 20.14, 20.15
- [x] 20.3 ticket priority, 20.7 response targets, 20.16 report (20.8 partial)
- [x] Reconciled rows already built by payroll claims and settlements: 12.1-12.9, 12.14-12.17, 19.12-19.14, 19.18, 22.15, 22.17
- [x] 12.11, 12.12 claim limits and 12.18 claims report
- [x] Reconciled 13.2, 13.13, 21.10, 22.21; fixed a refused claim leaving its receipt behind
- [x] 9.26 / 19.15 gratuity waiver on death or disablement (fixed-term still open)
- [x] 9.10 ESIC contribution sheet (layout unverified against the portal)
- [x] 9.27 bonus payment register and due date
- [x] 9.12 professional tax slab editor (other states' figures still to be entered)
- [x] 9.32 statutory deposit reminders
- [x] 13.3, 13.4, 13.11, 13.12, 13.14 loans (compiles; tests not yet run)

## Final test pass (run once all rows are done)

- User's instruction, 2026-12-26: merge each row straight to main; run the full tests after all the work.
- Seen after merging main on 2026-12-26: `SCIM provisioning (e2e)` failures. Resolved: core migration 0038 had not been applied locally.

## Tests and browser checks still to run

- Full `pnpm test` and `test:e2e` on everything since the statutory batch.
- Loans: e2e for approval, product limits, statement and closure PDFs, report.
- Browser: slab editor, deposit reminders, bonus register, ESIC button, exit reason, loan approval and limits.

- Browser check of the payment batches page is still to do.
- [x] employment letters (18.5-18.13, 18.15, 18.16, 19.19, 19.20); 18.14 salary certificate needs pay data

Needs my approval: ADR 0139 (supplier payment batches, proposed).
- [x] exit management 19.1-19.4, 19.6-19.8, 19.21, 19.22 (buyout, notice deduction and asset recovery still open)
Needs my approval: ADR 0140 (depreciation run reversal, proposed).

CI on 2026-12-26: the one failing e2e on main was payroll-weekly (stale constructor arguments after the ESIC commit); fixed in passing.
Needs my approval: ADR 0141 (input tax credit adjustments, proposed).
Needs my approval: a TDS return export with full (unmasked) PANs.
- [x] performance: goals, KPIs, OKRs, progress (14.1-14.3, 14.15)
- [x] performance: cycles, assessments, 360 feedback, competencies, approval and release (14.4-14.13, 14.16); no browser check yet
