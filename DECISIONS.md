# Decision log (HRMS checklist work)

Each entry: the question, the advice (from the advisor review), what was chosen, and why. Architecture ADRs stay in `docs/adr/`.

## 2026-12-26 — Notes and write-offs wait as voucher drafts

- Question: how does a note or write-off get approval without a second approval path?
- Advice: carry a document payload on the voucher draft, and revalidate at posting.
- Chosen: the draft stores the request; the usual services post it. Raising it runs a trial post in a rolled-back transaction, so the checks exist once. A write-off always needs approval; notes only when ticked. Write-off leaves output tax alone.
- Why: one maker-checker path, one set of rules. Output tax relief on bad debts needs the tax adviser's answer.

## 2026-12-26 — Where the cap on notes lives
- Question: cap notes in the new notes service only, or for every note?
- Advice: inside the posting transaction under a lock on the original, counting Retail's notes too.
- Chosen: the check runs when the posting service writes a tax document that names an original, so both paths are covered. Per-item remainders only count notes that name the item; the total cap covers the rest.
- Why: one place cannot be bypassed.

## 2026-12-26 — What a register is built from
- Question: extend the GST return's register, or read the vouchers again?
- Advice: read the vouchers; the return filters by registration, drops documents reversed in the period and splits by rate, so it cannot tie to the ledgers.
- Chosen: a paged query with one row per voucher; reversals and returns are negative rows on their own dates. The GST returns are unchanged.
- Why: an accounting register has to add up to the ledgers.

## 2026-12-26 — What "direct equals indirect" can mean
- Question: the plan asks the two cash flow methods to agree; section by section they cannot.
- Advice: they agree on opening, change and closing cash; per section a credit purchase or depreciation moves only the indirect figure.
- Chosen: test the three totals, show the per-section difference as "non-cash movements", and test that it sums to zero.
- Why: that is the accounting identity.

## 2026-12-26 — Year-end journals in the cash flow
- Found: the report counted closing journals, so a closed year showed no profit and the same amount under financing.
- Chosen: leave them out, as profit and loss does; an e2e test covers it.

## 2026-12-26 — How the profit and loss knows its sections
- Question: group by the free-text schedule line, or a typed field?
- Advice: a typed section on the group, inherited, with preset defaults and a fallback by nature.
- Chosen: that. The schedule line stays as text for the balance sheet presentation.
- Why: free text cannot drive a subtotal safely.

## 2026-12-26 — APR-1 was ticked too early
- Question: does the approvals page meet the whole plan entry?
- Advice: no; amount, branch and department conditions, return-for-correction and delegation must be checked.
- Chosen: back to partial. Amount and branch are already in the approval context; delegation is missing from core and drafts carry no department. Rejecting returns a draft to its author, which serves as return-for-correction.
- Why: the checklist must say what is really there.

## 2026-12-26 — Default GST and TDS accounts (SET-1)
- Chosen: nothing new. GST accounts are the tax ledger map (`tax/ledger-map`), TDS accounts are set with the withholding sections.
- Why: a second mapping could disagree with the first.

## 2026-12-26 — Accounting: the plan asks for confirmation at each phase
- Question: stop for confirmation, as CLAUDE.md and the pages plan ask?
- Advice: the later "do not stop to ask" instruction overrides it.
- Chosen: follow the plan's recommendations and proposed layouts, one PR per PROGRESS.md row.
- Why: it is the newer and more specific instruction.

## 2026-12-26 — Which drafts are built with which item
- Question: add the expense, income, note and write-off draft kinds with SET-1, VM-1 and APR-1?
- Chosen: each arrives with its own item (EXP-1, INC-1, CN-1, AR-2). The approvals page lists whatever drafts exist.
- Why: a draft kind without its document has nothing to post.

## 2026-12-26 — What counts as cash for the negative balance rule and default accounts
- Question: which ledgers must not go below zero?
- Chosen: ledgers in a group classed as cash for the cash flow statement, plus registered bank accounts; overdraft and cash credit accounts are exempt, and so are reversals and the year-end close.
- Why: `is_contra` marks offset accounts, not cash. An e2e test with a real bank account showed the difference.

## 2026-12-26 — An expense that names no account
- Chosen: it is paid from the default cash account, else the default bank account, and still needs payment approval where payments need it.
- Why: the approval check looked for a named account, so the default would have skipped it.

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

## 2026-12-26 — What commission is calculated from
- Question: Sales documents or retail bills, and at what value?
- Advice: record the salesperson on the posted retail bill (Sales documents are quotations, orders and challans only); base it on posted taxable value excluding tax, less returns; dated, validated rate; count each document once.
- Chosen: that. One rate per date for everyone; `pr_commission_items` holds what has been paid on.
- Why: counts money actually billed, and a second calculation cannot pay twice.

## 2026-12-26 — Weekly payroll
- Question: weekly runs, or weekly payments against a monthly run?
- Advice: pay on account and recover; daily and hourly pay only; prepare then pay so the separate-approver rule holds; refuse to approve a draft older than a weekly payment (ADR 0133, proposed).
- Chosen: that, at 80% of the wage earned by default.
- Why: statutory work stays monthly, and nobody is paid twice.

## 2026-12-26 — Which rate a returned sale takes
- Question: the rate on the return date or on the sale date?
- Advice: the sale date; the first version used the return date, which could claw back more than was paid.
- Chosen: the sale date, with a test across a rate change.

---

# Decisions (Employee Self-Service)

| Question | Advice | Chosen | Why |
|---|---|---|---|
| Who reads grievances? | Keep admin grants explicit, without grievances | HR roles with a separate grievance permission; managers never; not anonymous | Approved with the plan |
| First bank entry: write or hold? | Always hold on self-service | Held for approval; HR and onboarding paths unchanged | Otherwise an unreviewed account would be paid |
| Which HR files can an employee see? | Enforce in list and download | Own uploads, plus files HR shares (`shared_with_employee`, default off) | Approved with the plan |
| Self routes: extend existing controller or new file? | New file | `people/my-profile.controller.ts` | `feat/hrms-org` changes the existing controllers |
| Migration number | 0019 or later | People `0019` | 0017 and 0018 are taken on `feat/hrms-org`; migrations are tracked by name |
| Which People tabs do non-admins see? | Gate admin tabs | Hide designations, grades and rules; keep directory, departments, HR profiles; land on My profile | Members already have read access to the directory and profiles |
| Where to keep these two files? | - | Root of the ESS worktree, committed with the work | The main checkout is in use by another session |
| May pull requests be merged? | - | Yes: merge each ESS pull request into `main` once its checks pass | The user wrote "merge to main and push" |
| Helpdesk HR routes: one queue or two? | Separate routes, allowed kinds passed on every read and write | `helpdesk/tickets` and `helpdesk/grievances` | A grievance id on the ordinary route is "not found" |
| Assigning tickets | Take and release for the caller only | Same | No need to look up another person's permissions |
| Notifications for tickets | Leave out of this version | No events or email | No checklist item needs it, and it keeps grievance text out of logs |
| How can grievance access be granted? | It must be in the role editor's list | Added to `PERMISSION_CATALOG`, in no default role | Owner can grant it to a custom role |
| Where do company policies live in self-service? | Check a person with no onboarding journey can open them | Keep them in Onboarding, link from Announcements | Verified by e2e; no second policy store |
| Who may publish to the whole company? | - | Branch-limited HR must choose one of their branches | Matches the branch limits already on People |
| Accepted policies could not be reopened | Keep a Read action | Added | The item is "access company policies" |
| Could an admin reach grievances through an API key? | Check and pin with a test | Already refused: a key cannot exceed its creator | e2e |
| Mobile: payslip PDF | Use a download helper, else add Expo file and sharing packages | Added `expo-file-system` and `expo-sharing`; token in a header, cached file deleted | No helper existed |
| Mobile: only the first module was reachable | - | Added a Home menu to the shell | New screens would otherwise be unreachable |
| Mobile: text and scope | Follow existing screens; HR queues stay on web | English literals, employee features only | The app has no translation library |
| Mobile: when to delete the payslip PDF | Deleting right after sharing can break "Open PDF" on Android | Before the next download and at logout | The chosen app may read the file later |
| Terminals cannot authenticate: public endpoint or something on site? | No public route without sign-off | A collector on the company network with an API key | CLAUDE.md |
| Who parses the log? | Collector and upload must share one id function | The API parses both | One parser cannot disagree with itself |
| May a key push with the punch permission? | - | New `attendance:devices:create` | The punch permission also adds manual punches, and keys could not be given it |
| Treat device numbers as employee codes? | Only as an explicit setting | Not offered; every number is enrolled with the date of agreement | ADR 0118 requires agreement |
| Face terminals under HR-06 | Check the decision covers them | Built: no templates, off by default | HR-06 option 3 accepts device results |
| CORS refused PUT | - | Added PUT | Confirmed by preflight and in the browser |

## Weekly pay: what "complete" means

- Question: 8.2 was ticked on `main`; what was still missing for daily and hourly workers?
- Advice: keep ADR 0135's design (no weekly statutory runs, no weekly pay for monthly salaries) and close the operational gaps.
- Chosen: reversal of a wrong payment, a bank file per paying ledger (each row in one file only), a wage slip, and paying chosen rows.
- Why: without these a mistake could not be undone and one disputed worker blocked everyone.

## Weekly pay: when a payment can no longer be reversed

- Question: refuse once the month is approved, or once the recovery has been taken?
- Advice: refuse in both cases.
- Chosen: refuse only once an approved run has taken the recovery. A recovery the month could not bear is still waiting, so reversing it is safe and nothing approved changes.

## Weekly pay: duplicate ADR number

- Question: 0133 was used by both weekly wages and task rules.
- Chosen: weekly wages is now 0136 (0135 went to attendance terminals); the released migration's comment is left as it was.

## ADRs 0134 and 0136 accepted

- Question: both were `proposed` and listed for the user.
- Chosen: marked accepted on the user's message "complete all pending" (2026-12-26), sent in reply to that list.

## Minimum wage (9.28, 9.29)

- Question: where do minimum wages live, and what is compared?
- Advice (build order review): dated rule data; ship no statutory value without a cited source.
- Chosen: `min_wage.<STATE>` rows in the existing rule store, entered by the tenant; a `wageCategory` on each pay assignment; the agreed amount of components tagged `basic` is compared with the rate of the same pay basis. A warning on the payslip, not a block.
- Why: no figure is assumed, no conversion between monthly and daily rates, and people without a category are untouched.

## Helpdesk response targets (20.3, 20.7, 20.16)

- Question: how is a target measured, and who sees what?
- Chosen: clock hours from raising, one target per priority, none by default; HR sets priority, the employee does not. The report leaves grievances out so their numbers are not visible without the grievance permission.
- Why: no working calendar exists to count business hours against, and grievances are deliberately narrow.

## Claim limits and report (12.11, 12.12, 12.18)

- Question: what is an expense policy here?
- Chosen: optional most-per-claim and most-per-month on each category, in a stated currency; a claim counts until rejected or withdrawn; the month is the tenant's month when the claim is sent. No limit is set by default.
- Why: categories already carry the policy that exists; grade or role policies need a rule model nobody has asked for.

## Gratuity waiver on exit

- Question: where is the reason for leaving recorded, and which cases waive the five years?
- Chosen: the reason is chosen when the settlement is prepared (death or disablement) and kept in the run's rule snapshot; the list of reasons is a dated rule (`gratuity_waiver`), installed with "Install rules". Fixed-term is not built.
- Why: death and disablement are plain in the 1972 Act s.4(1). For fixed-term contracts the pro-rata threshold was reported inconsistently and the official text was not found. A nominee's bank details are not handled: a death settlement pays into the employee's account on file.

## Statutory deposit reminders (9.32)

- Question: what is reminded, to whom, and when?
- Chosen: PF, ESI and tax deducted, from dates in a dated rule, only for months with approved run lines; emailed once per deposit to addresses in payroll settings, a set number of days ahead (default 7), by a daily worker job.
- Why: the dates vary by law and change, so they are rule data; professional tax and welfare fund dates differ by state and were not sourced.

## Loan approval, limits and papers (13)

- Question: what makes a loan eligible or approved without reading payroll from the loans module?
- Chosen: per product, an approval switch (approvals engine, subject `loans.account`), a most-per-loan amount and a most-open-per-employee count; statement and closure letter as PDFs.
- Why: salary-based rules would cross the module boundary; service-length rules need a People dependency loans does not have. Tests are deferred to the end at the user's request.

## Exit management (19)

- Question: a new exit module, or part of People?
- Chosen: part of People, which already holds leaving dates and employment stints. HR decides an exit directly rather than through approval chains, because approval must record the leaving date in the same action. The settlement takes death or disablement from the approved exit when nothing is chosen.
- Why: a new module would read and write the profile across a boundary.

## Expense and income entries are voucher drafts

- Question: a new expense table, or the draft table?
- Advice: store the request as a draft document and work out tax at posting through the existing invoice service.
- Chose: that. No new table; approval, attachments, history and cancel come with drafts.
- Why: one posting path, and an unposted entry cannot touch a balance.

## Recurring entries copy a draft

- Question: a separate form and schema per entry kind, or repeat an existing draft?
- Advice: template plus occurrence table, drafts from the worker, never bypass approval.
- Chose: copy a draft into the template. All four kinds come with no second entry form, and the contents were already validated.
- Not done: editing a schedule (pause it and make another), mail alerts on failure.

## Permissions and tables of recurring entries, petty cash and budgets

- The plan names permission resources `recurring`, `petty-cash` and `budgets`. Existing ones were reused (voucher-drafts, ledgers, reports) to avoid widening every role; a later change can split them.
- Tables were written by hand following the repo's patterns, not by `generate:model`, because the generator's list and CRUD shape does not fit drafts, versions or counts.

## Depreciation preview and reversal

- Question: how to correct a wrong run when runs and lines are append-only?
- Advice: only the latest run, not after a disposal, all journals and the reversal record in one transaction; preview shares the run's code.
- Chose: that; ADR 0140 (proposed).
- Not done: approval of a run, per-asset schedule and book value reports.

## GSTR-2B import format

- Question: build a parser for the portal's JSON?
- Advice: no official schema, so do not guess from vendor samples; import our own documented columns.
- Chose: CSV/XLSX with fixed column names. The official FAQ (tutorial.gst.gov.in FAQ_gstr2b) names Excel and JSON downloads but publishes no schema; the manual page could not be fetched.

## GST set-off

- Question: what can be confirmed about the credit utilisation order?
- Advice: keep it as dated rule data with verified false, and check an official source.
- Chose: that. The CBIC Act pages returned 404 and the circulars page failed, so nothing is confirmed; an adviser must sign off.

## PAN storage

- Question: where does the PAN cipher live, when Accounting must not import People?
- Advice: move the cipher to core and prove old ciphertext still opens.
- Chose: nothing to move. `SecretCipher` is already in core; People's `PiiService` is a thin wrapper and stays. Accounting uses the cipher and `pii.config` with its own purpose and context.

## Advances and refunds

- Question: what counts as an advance, and how is one refunded?
- Advice: an ordinary refund voucher leaves the advance open; give the refund a bill and allocate the advance to it in the same transaction.
- Chose: unapplied party lines of payment and receipt vouchers (journals and credit notes are not advances). `advances/refund` does both together and is refused where receipts or payments need approval, like settling a bill.

## Accounting audit view and failed events

- Question: what does the accounting view of the audit trail show, and which events may be retried?
- Advice: generic write rows are named by route, so filter by entity too; show no raw error text; list only events an accounting handler has not finished.
- Chose: that. Owners and admins only, as for the tenant trail. No IP, browser or error text. Failed events show type, date and attempts; the detail stays in the server log.

## Failure mail and expense reports

- Question: may a mail or an error message carry database text, and is a separate expense report needed?
- Advice: keep only our own messages; a mail problem must not stop the sweep.
- Chose: that. Expense by account is already the profit and loss, so no separate expense report was built.

## TDS at payment

- Question: which payment paths deduct, and how is a later bill kept from deducting again?
- Advice: deduct on the part not set against a bill.
- Chose: a dedicated supplier advance that deducts when a section is chosen, as a bill does. Settling a bill and payment batches pay billed amounts, so nothing is left to deduct. The entry is marked as an advance and a later bill under the same section and year leaves that amount out. Hand-typed payment vouchers do not deduct. An advance with recorded tax is reversed, not refunded. An adviser should confirm the treatment.

## Depreciation approval

- Question: how does an approved run get posted, given that assets run nothing in the worker?
- Advice: make the run an approval subject and keep preview equal to the posted run.
- Chose: the request stores a fingerprint of the preview; after approval in the approval centre a permitted user posts it, and it is refused if the books would now differ. The requester cannot decide it. Turning the setting off needs only the settings permission.

## Asset impairment, revaluation and transfers

- Question: which asset events can be built without new accounting policy?
- Chose: transfers within a branch and maintenance are records only. Impairment posts Dr a chosen loss ledger, Cr accumulated depreciation, needs depreciation booked to that day, restarts straight line over the remaining life and blocks reversing that run. Revaluation (needs a revaluation reserve and its release) and moves between branches (need inter-branch posting) are not built.

## Scheduled accounting reports

- Question: reuse which builder?
- Advice: do not add a third report builder; reuse what exists.
- Chose: no builder. A schedule names one of the standard reports; the existing export tables and the shared period arithmetic (moved to core from Retail) make the file, with the person's rights on the day.

## Stand-in approvers

- Question: how to delegate without widening who can approve?
- Advice: resolve delegations when reading and deciding, never as stored assignees; not transitive; no overrides; drop requester and subject before matching.
- Chose: that, with the colleague named by email so no member directory is opened to every approver.

## Fiscal year default differs between books and voucher series
- Question: a fresh tenant's dashboard starts in January but voucher numbers run April to March.
- Advice: check where each comes from; keep January if intended, confirm it can be changed, and record it.
- Chose: left as is. ADR 0099 sets the tenant default to January and it is changeable on the Periods page. Changing the default would move year close for existing tenants.

## Performance module (14)

- Question: CLAUDE.md asks for the module spec to be confirmed first.
- Chosen: went ahead without asking, as instructed, and recorded the shape in ADR 0143. Generated with `generate:module` and `generate:frontend-module`; the unused mobile stub was removed.
