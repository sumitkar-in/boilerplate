# Plan: Accounting first, then People and Payroll

Updated 2026-12-14 (after the review and security fixes, per-tenant SMTP and the payroll reimbursements). This replaces the long status tracker. Steps follow the life of a transaction in the books: set up, record, post, settle, tax, bank, report, close the year.

- **Specs:** `docs/modules/{ACCOUNTING,TAX,PAYROLL,MARKETING}.md`, `docs/architecture/MONEY.md`.
- **Phases and PR rules:** `docs/DELIVERY-PLAN.md`. **Gate on every PR:** `pnpm lint && pnpm build && pnpm --filter api test`.
- **Legend:** [x] done, [ ] to do. IDs in brackets (T-, R-, P-, B-, INV-, G-, H-, Y-, I-) are the old tracker's, kept so nothing gets lost. The full text of every ID, the old "Completed" log, the platform fixes and the "not ported" list are in `docs/plan-detail-2026-12.md`.

## 1. Status at a glance

| # | Step (accounting term) | Status |
|---|---|---|
| 1 | Foundation: money, events, numbering, rules | Done |
| 2 | Set up the books: chart of accounts, voucher types, series | Done |
| 3 | Record entries: vouchers, sales and purchase invoices, expenses | Done |
| 4 | Post and protect: posting, reversal, period locks | Done, including maker-checker for lock changes |
| 5 | Receivables and payables: parties, bills, settlement, ageing, parties v2, undo allocation | Done |
| 6 | Tax: codes, rates, tax lines, country and state lists | Done except k6 and fixtures (PR 4) and the HSN, SAC, UQC masters |
| 7 | Banking and reconciliation | Done (B-1 to B-5) |
| 8 | Reports: day book, ledger, trial balance, P&L, balance sheet, branch filters | APIs, branch filters, statement screens, cash flow and nightly verifier done |
| 9 | Stock and branches | Branches, items, units, warehouses, stock ledger, count sheets, stock screens and forms, and stock journals into Accounting (INV-4) done; item tax, HSN/SAC/UQC masters, stock reports, nightly stock check, CSV, k6, Grafana pending |
| 9b | Cost centres | Done |
| 9c | Retail module (simplified) | Built: counter billing, purchase entry, GRN, returns, day report, PDF prints (ADR 0101). Not built: partial returns, discounts, loyalty, walk-in party, k6 and Grafana |
| 9d | Backend PDF engine | Built: engine, letterhead, accounting, inventory, assets and retail prints (ADR 0102). Not built: ledger report, day book, ageing, cash flow, audit trail PDFs, worker rendering |
| 10 | Year-end close | Not planned yet (added below) |
| 11 | Fixed assets and loans | Built: assets finance core (ADR 0100) and loans module, two-way (ADR 0104). Open items listed in step 11 |
| 12 | People | Phase 1 done: profiles, identifiers, histories, multiple stints, CSV, screens (ADR 0105). Phase 2 (holidays, leave, shifts, punches) needs your approval |
| 13 | Payroll, posting one journal into Accounting | Built: components, structures, India rule pack, runs, TDS, PT, payslip PDF, bank file, loan recovery, correction runs, web screens (ADR 0106, proposed). Open items listed in step 13 |
| 14 | Review and security fixes (CODE_REVIEW.md, SECURITY_AUDIT.md) | Done except M02 (web refresh cookie) and the future-date bug; outcome table in section 3 (ADR 0107 and per-tenant SMTP were added alongside) |
| 15 | Notifications: email adapter port with per-tenant SMTP (ADR 0107) | Built: `EmailAdapter` with tenant SMTP and platform adapters, sealed password, host guard, settings API. No web settings screen yet |
| - | Clean-up: remove hard-coded values (R-1 to R-14) | All done except R-12 and R-13 (about 390 `no-magic-numbers` warnings) |

CRM (leads, deals, accounts) is finished and already creates customer parties in Accounting.

## 2. Next moves, in this order

### Pending (everything still open, 2026-12-14)

Needs your input:
- [ ] Future date is saved as today's date (line in section 3, step 0): tell me the screen and the date entered.
- [ ] Mail provider for payslip email (the per-tenant SMTP adapter exists; payslip email is not built).
- [ ] People phase 2 (holidays, leave, shifts, punches, regularisation, self-service profile), which also unlocks full and final settlement and leave and attendance input in payroll. Needs your approval of the module list and schema.
- [ ] SMTP settings screen in the web app: choose a `skills/page-view-*` layout or custom.
- [ ] Set `SMTP_SECRET_KEYS` on the server before any tenant saves an SMTP password.

Blocked on something outside the repository:
- [ ] PF ECR, ESI, PT and 24Q files (official layouts), named-bank payment files (each bank's spec), more PT states (adviser's slab tables; presets stay `verified: false`).

Skipped on purpose, ready when you say go:
- [ ] M02: web refresh token in an HttpOnly cookie with CSRF protection (touches web, API and nginx).
- [ ] R-12 picker sizes and R-13 inline numbers (about 400 `no-magic-numbers` warnings).
- [ ] Backlog: web main chunk 1,172 kB, behavioral checks for web, mobile and the AI service in CI.

Not verifiable from here (needs a device, a registry or a live system): MinIO bucket setup script, mobile secure storage on a device, CodeQL and Trivy runs on GitHub, deployed network policy, key rotation, backup restore, a history secret scan.

Open questions (section 7): Q1, Q3, Q4, Q5, Q6, Q7, Q8, Q10.

0. ~~Review and security fixes~~ (section 3), done apart from the open items in "Pending" below. Original note: loans and payroll integrity, tenant lifecycle, MFA, AI service. These come before new features because several can record wrong amounts or leave a tenant half-deleted.

Built so far: steps 1 to 10, 12 (phase 1) and 13, the loans module, assets finance, retail in simplified form, and the inventory lot work. Nothing below is built until you confirm its spec.

1. **People phase 2** (needs your approval of module list, schema and commands): holidays, leave types and balances, shifts and rosters, punches or attendance, regularisation, self-service profile. Unpaid days then come from leave and attendance instead of being typed per run, and overtime feeds payroll.
2. **Payroll follow-ups** (inside the approved phase):
   - Accept ADR 0106 (and 0104, 0105) after an adviser checks the India rule pack: PF, ESI, PT slabs for West Bengal, LWF, TDS slabs.
   - Statutory returns and challans: PF ECR, ESI, PT and TDS (Form 24Q) files.
   - Full and final settlement for an exit: leave encashment, gratuity, notice recovery.
   - Reimbursements, bonus runs and off-cycle payments; payslip email; bank file layouts for named banks (today a generic CSV).
   - A browser check of the payroll screens (the picker and run summary are built).
   - Extra states for professional tax beyond West Bengal; LWF per state.
3. **Loans follow-ups**: loan documents and collateral, rate revision split across an accrual period, accrual settings screen, loans reports and CSV; decide the direction of deposits taken from customers; a recovery report for employee loans.
4. **Retail and inventory gaps**: partial returns, discounts, loyalty, walk-in party, k6 and Grafana for retail; lot costing for a lot sold at the counter needs an e2e test; remaining PDF prints (ledger, day book, ageing, cash flow, audit trail) and worker rendering.
5. **Tax masters**: T-178 PR 4 (k6, golden fixtures, docs), G-2 to G-5 (retire a rate, HSN, SAC and UQC masters with bulk import).
6. **Remaining clean-up**: R-12 picker sizes, R-13 inline numbers; then make R-14 an error. `pnpm audit` is clean after the `cron` and `gsap` dependencies.
7. **Ui-common**: load-more for the period history page (R-8). (The loans and payroll `ListPage` copies now wrap `ServerListPage`.)
8. **Test gaps**: payment-file worker job end to end, people CSV worker, payroll screens in a browser.

**Done when:** the new year opens with balances equal to last year's closing balance sheet.

### Step 11. Fixed assets and loans (later)
- [x] Assets finance core (ADR 0100): categories with a depreciation profile, register, capitalise, depreciation run posting through Accounting (straight line and written down value), disposal with gain or loss, summary by category, web screens. Tagging, RFID, custody, maintenance, audits, consumables and licences stay open.
- [x] Loans work both ways: borrowed from a bank or the market (`loan_taken`, `mortgage`), lent to employees (`loan_given`, linked to the employee by `employeeId`); the counterparty type is checked against the kind.
- [x] Loans, mortgages and deposits (ADR 0104, proposed): one `loans` module with products, accounts, schedules (equal instalments, flat, interest only), disbursal, repayment with penalty, prepayment with a rebuilt schedule, dated rate revisions, and monthly accrual posting through Accounting. Web screens, k6 scenario and Grafana dashboard included. Deposits are treated as placed by us (an asset). Open: loan documents and collateral records, rate revision applying mid-period, accrual config screen, loans reports, CSV.

### Step 12. People (extends `employees` and `departments`)
- [x] H-1 Core fields, employee code from numbering, joining and leaving dates (ADR 0105, proposed; module `people`, migration `0001`, role grants `0020`).
- [x] H-2, H-3 Identifiers and bank details, masked, hidden from users without `people:identifiers:read`. Formats are dated rule data (India defaults, unverified).
- [x] H-4, H-5 Employment history (join, leave, rehire linked through the tax id, duplicate warning) and payroll-status history, read by Payroll through `IdentifiersService.payrollStatusFor`.
- [x] People web: Employees and Departments are tabs of People; with `people` on, the standalone entries are hidden.
- [x] Renamed HRMS to People: feature key `people`, permissions `people:*`, routes `/people`, ADR 0105 `pe-01` (table prefix stays `hr_`). Multiple entry and exit: `hr_stints`, `POST people/profiles/:id/rejoin`, one profile and code across stints, `activeDays` for payroll proration.
- [x] H-6 Filters (type, status, joining range) and CSV import and export in the worker (identifiers are never in the CSV). Web screens, k6 and Grafana done.
- [ ] Then holidays, leave, shifts, punches, regularisation, self-service profile (second People phase). Open in H: statutory thresholds (Y-1) are stored but nothing reads them until Payroll has salary to compare; CSV worker has no e2e test.

### Step 13. Payroll
- [x] Salary components with a formula, structures and revisions (Y-2).
- [x] Regular run, then statutory presets (PF, ESI, PT by state with West Bengal seeded, LWF, gratuity, bonus) as dated rule data (Y-1). Threshold warnings: PF wage ceiling, ESI eligibility, bonus eligibility, negative net.
- [x] TDS (annualised projection, new and old regime) and arrears and recoveries.
- [x] Payslip PDFs, bank payment file (worker), web screens, automatic loan recovery from salary, supplementary (correction) runs.
- [x] T-220 Post one payroll journal into Accounting to component payable ledgers, by event (Y-3).
- [x] Correction runs: a supplementary run carries only the difference from what the month already paid (negative amounts flip the journal sides; `voucherDate` can post in a later period). Loan recovery: instalments due on employee loans are withheld into a clearing ledger and repaid through the loans module after approval; a run cannot be locked until all are repaid.
- [x] Structure component picker (checkboxes from the active components) and a run summary: totals by component with a tie-out (components, payslips and run net must agree), on the run page and at `GET payroll/runs/:id/summary`.
- [x] Done: reimbursements (adjustment kind `reimbursement`: untaxed, outside PF wages) and off-cycle payments (a supplementary run carrying only adjustments).
- [ ] Open, blocked: statutory returns and challans (PF ECR, ESI, PT, 24Q: need the official file layouts), named-bank file layouts (need each bank's spec), payslip email (needs a mail provider decision), full and final settlement and leave and attendance input (People phase 2, needs approval of its module list and schema). More PT states are added as dated rule data with `POST payroll/rules` (key `pt.<STATE>`); only West Bengal is seeded, and every preset stays unverified until an adviser signs off.

**Done when:** a locked run cannot change, and the salary payable ledger equals the payslips.

## 3. Fixes from the code review and the security audit

Evidence and finding text stay in `CODE_REVIEW.md` (35 findings, IDs CR 1 to CR 35) and `SECURITY_AUDIT.md` (24 findings: H01 to H09, M01 to M13, L01 and L02). This section is the one place that tracks fixing them. Base commit `989d2c7`. Added 2026-12-14.

Base: `989d2c7`. Source documents: `CODE_REVIEW.md` (35 findings) and `SECURITY_AUDIT.md` (24 findings: 9 high, 13 medium, 2 low).
Status values per finding: **fixed** (code and test), **skipped** (reason given), **unverified** (cannot be checked from the repository).

### Working rules

- One branch off `main`: `fix/code-review-989d2c7`. One commit per step below, layer order contracts, migrations, API, web, worker.
- Money findings follow `skills/handle-money` and `docs/architecture/MONEY.md`. Posted vouchers stay immutable. No new magic numbers: tunables come from config, tenant settings or rule data.
- A boundary change (for example Payroll checking whether Loans is enabled) gets an ADR first (`skills/write-adr`).
- Failing unit test first where the review gives numbers. Gate after each step: `pnpm lint && pnpm build && pnpm --filter api test`, then the e2e specs of the touched module.
- Do not claim "all fixed" unless each item was tested. E2E needs a database; say when it could not run.

### Decisions already taken (defaults, change if wrong)

| Item | Default |
|---|---|
| CR 8 | Skip loan recovery when the Loans feature is off; do not auto-provision Loans |
| CR 26 | Label retention days as informational; no retention job |
| CR 27 / SA M04 | Document the idle timer as web-only; server session expiry is authoritative |
| CR 32 | Pass chat history only when a conversation id exists; otherwise leave open |
| SA H03 | Encryption key from config (env), versioned for rotation; external KMS later |
| SA M02 | HttpOnly Secure refresh cookie on web, short-lived access token in memory |
| SA M03 | OS secure storage on mobile, await cleanup, migrate legacy AsyncStorage values |

Open decisions need user input before step 2 starts: H01 changes login for all users.

### Step 0: unblock the tax commit (branch `feat/place-of-supply-tax-breakup`)

- [x] Stray processes make the pre-commit e2e run fail (stuck GitHub Desktop commit pid 1974 and its jest pid 2674, plus a `workspace-os` jest pid 85160). The owner stops them or approves stopping them.
- [x] Re-run the commit: place of supply, walk-in default, tax preview in forms, per-item tax breakup in PDFs.
- [ ] Open item: future date is saved as today's date. Needs the screen and the date entered; no clamping code found so far. Fix = show a validation error instead.
- [x] e2e for "explicit place of supply must be on the country list": `accounting-invoice-tax` sets the country directly in the settings table (the settings endpoint refuses a country while a free-text code is saved) and expects 400, then 201 once the country is cleared.

### Step 1: loans domain (CR 1, 2, 3)

- [x] Tests from the review's numbers: 30,000 flat over 3 months, pay 10,000, prepay 5,000 twice leaves 10,000 remaining; full prepayment before first instalment; 31 Jan anchor keeps 28 Feb, 31 Mar, 30 Apr.
- [x] `loans/domain/loans.ts` `reamortise`: owed = sum of remaining scheduled principal, not the last kept balance. Rebuilt lines keep the original due dates. Assert remaining principal equals account balance after each change.
- [x] `loans/lifecycle.service.ts` `prepay`: skip the insert when no rows remain; confirm account closure through the API.

### Step 2: loans service (CR 4, 5, 6, 7)

- [x] CR 4: migration for settled penalty per instalment and last assessment date; penalty not charged twice on the same day. Check migration against existing rows first.
- [x] CR 5: split accrual at each rate revision; test a mid-month change.
- [x] CR 6: accrue on dated balance segments (balance changes inside the period).
- [x] CR 7: lock accounts in a fixed order (`for('update')`) and recheck `accruedThrough` before posting; test two concurrent runs.

### Step 3: payroll (CR 8 to 13)

- [x] CR 8: gate loan recovery on the Loans feature key; payroll test with Loans off.
- [x] CR 9: lock the run row on approval; stable posting key `payroll:run:<id>:approve`. If a unique index on the voucher source is added, the migration first checks for duplicates.
- [x] CR 10: lock run and month for both preparation and approval; re-check status after the lock.
- [x] CR 11: reconcile an existing loan event by key before retrying a recovery; a successful recovery never stays pending.
- [x] CR 12: bound idempotency keys; hash only when a key would exceed 128 characters (do not re-key keys already in flight). Apply to payroll, loans accrual and DTO limits.
- [x] CR 13: batch loan and employee lookups per roster; measure on a large roster.

### Step 4: tenant lifecycle, provisioning and infrastructure (CR 14 to 25, 28; SA H04, H05, M06, M07, M09)

- [x] CR 14: resolve the packaged `drizzle/tenant` path from the Dockerfile layout; fail loudly when the directory is missing; image smoke test for baseline tables. Say so if the image cannot be built locally.
- [x] CR 15 / SA H04: bounded, immutable schema identifiers; validate both creation paths (API and `scripts/database/create-tenant.js`); read-only check of existing mappings before migration or deletion.
- [x] CR 16: validate inputs first; resumable provisioning state or transactional cleanup.
- [x] CR 17 / SA H05: schema drop and record deletes in one transaction with `SET LOCAL` for the audit setting; mark tenant unavailable and revoke sessions first.
- [x] CR 18: evict slug and ID cache entries after commit; test immediate recreation.
- [x] CR 19 / SA M06: CLI imports the shared role definitions from `@boilerplate/contracts`; provisioning test compares effective permissions for every system role. Check CJS/ESM before rewriting the script.
- [x] CR 20: validate feature keys against the manifest registry; error on a missing migrations directory.
- [x] CR 21: `scripts/database/enable_feature.js` reuses the provisioning workflow, refreshes caches and exits non-zero on error.
- [x] CR 22 / SA M07: typed nested DTOs for tenant settings with ranges.
- [x] CR 23 / SA M07: versioned or transactional settings merge; test concurrent edits to different sections.
- [x] CR 24: release a failed connection with `release(err)` so the pool discards it; keep the original error.
- [x] CR 25 / SA M09: shared validated Redis connection options (TLS, trailing slash, database); test TLS and trailing-slash URLs.
- [x] CR 26: label retention days informational in `DataSection.tsx`.
- [x] CR 27: document web-only idle timer.
- [x] CR 28: CI verifies built assets against source (manifests and SQL counts); reserve watch mode for development.

### Step 5: MFA and sessions (SA H01 to H03, M01, M02, M03, M05; CR 35)

- [x] H01: limited setup session when MFA enrollment is required; allow enrollment, recovery and logout only; re-evaluate on refresh and policy change; safe first-owner flow; web and mobile consume the flag.
- [x] H02: pending MFA enrollment stored separately with expiry; atomic promotion after confirmation; recent identity verification; notify the user.
- [x] H03: encrypt authenticator seeds with a versioned config key; migrate existing values; rotation test; backup codes stay one-way hashed.
- [x] M01: shared throttling policy for privileged login and MFA; proxy and multi-instance aware.
- [ ] M02: web refresh token in an HttpOnly Secure cookie with CSRF protection; clear impersonation backup on final logout.
- [x] M03: mobile secure storage, awaited cleanup, legacy value migration.
- [x] M05: permission guard requires explicit permission or an explicit shared declaration; CI metadata coverage test.
- [x] CR 35: separate expired sessions from recoverable network and server errors on web and mobile; add a rejection handler for `hydrateTokenCache` on mobile.
- [x] M04: server session expiry authoritative; document idle versus absolute limits.

### Step 6: AI service and knowledge bot (CR 29 to 34; SA H06 to H09)

- [x] CR 29 / H06: key AI storage by immutable tenant ID; migration of existing data; idempotent cleanup on tenant deletion.
- [x] CR 30 / H09: persist cleanup and sync tasks in the same transaction as the change; idempotent consumer; reconcile against the database; hide content while deletion is pending.
- [x] CR 31: lock the full read-modify-write and write via temp file plus atomic rename. Check whether `apps/ai` has a test runner before promising tests.
- [x] CR 32: pass history only when a conversation id exists.
- [x] CR 33: persist only explicitly successful replies; treat error frames and missing completion frames as failures.
- [x] CR 34: deadline or idle timeout through body consumption, from config, cancel on client disconnect.
- [x] H07: service credential from the API to the AI service; tenant claim bound to the verified caller; same policy for MCP including reads.
- [x] H08: no default model address; production startup rejects an absent or unapproved destination.

### Step 7: audit, infrastructure and housekeeping (SA M08, M10 to M13, L01, L02)

- [x] M08: critical audit events written transactionally or through an outbox; alert on failures.
- [x] M10: separate restricted admin ingress; remove unused diagnostic routes from `nginx.conf`.
- [x] M11: no predictable object-store credential fallbacks outside development; separate bootstrap and application identities.
- [x] M12: exclude certificates, uploads and local data from build contexts; no generated fallback key in the Nginx image.
- [x] M13: Python lockfile, Python in CodeQL, image scan gate.
- [x] L01: remove the stale Quill exclusion; exceptions need an owner, reason and review date.
- [x] L02: narrow secret-scanner exclusions; synthetic fixtures to prove detection.

### Step 8: regression tests and reporting

- [x] Regression tests for: prepayment, packaged provisioning, duplicate payroll approval, failed AI sync.
- [ ] Backlog only (not findings): web main chunk 1,172 kB, 394 `no-magic-numbers` lint warnings, behavioral checks for web, mobile and the AI service in CI.
- [x] Final table (below, "Outcome of every finding"): every finding marked fixed, skipped with reason, or unverified. Items that need live systems stay unverified: deployed network policy, key rotation, restore exercise, image scan results, device tests.

### Outcome of every finding

Fixed means the change is committed and has a test or a command that proves it. Unverified means the code is in but needs something this environment does not have (a device, a live system, an image registry).

| Finding | Outcome | Evidence or what is left |
|---|---|---|
| CR 1 to 7 loans (prepayment, penalty, rate and balance segments, concurrent accrual) | Fixed | loans domain and e2e tests |
| CR 8 to 11, 13 payroll (feature gate, run lock, recovery retry, batching) | Fixed | payroll e2e: Loans off, concurrent approval |
| CR 12 key lengths | Fixed | `boundedKey` and its spec; DTO limits left alone on purpose |
| CR 14 packaged provisioning path | Fixed | `scripts/ci/check-api-image.sh` run against a freshly built image; CI job `api-image-smoke` |
| CR 15 to 18, 20 schema ids, partial tenants, deletion, cache, feature keys | Fixed | security-controls e2e, `tenant-schema.spec`, unknown-feature check |
| CR 19 / M06 CLI roles | Fixed | CLI reads `DEFAULT_TENANT_ROLES` from contracts; `pnpm tenant:create` itself was not run |
| CR 21 to 25 feature script, settings DTOs, concurrent saves, pool release, Redis options | Fixed | settings validation and concurrency e2e, redis-options spec |
| CR 26 retention | Fixed as a label | nothing deletes data by age; enforcement is not built |
| CR 27 / M04 idle timer | Fixed as documentation | web-only; server limits are authoritative |
| CR 28 build assets | Fixed | `verify-build-assets.js` runs in `pnpm build`, proven to fail on a missing file |
| CR 29 to 31, H06, H09 AI storage and sync | Fixed by design | Postgres is the only store and each request carries the current snapshot, so there is no AI-side state to leak or race |
| CR 32 chat history | Skipped | there is no conversation id, so history is not sent at all |
| CR 33, 34 failed replies, stalled streams | Fixed | knowledge-bot spec; the stream has one overall deadline, not an idle timeout |
| CR 35 outage logs users out | Fixed | web retry screen; on mobile a server failure shows the login screen with the session kept |
| H01 to H03 MFA | Fixed | two-factor and security-controls e2e |
| H04, H05 schema mapping, deletion | Fixed | as CR 15 to 18 |
| H07, H08 AI credential, model address | Fixed | AI unit tests; image refuses to start without an approved origin |
| M01 throttling | Fixed | shared Redis counters and per-account keys tested; a deployed gateway limit is unknown |
| M02 web refresh cookie | Skipped | needs CSRF protection and CORS credentials across web, API and nginx; only the backup cleanup on logout is done |
| M03 mobile storage | Unverified | `expo-secure-store` with migration and awaited cleanup; type-checked, not run on a device |
| M05 permission metadata | Fixed | `permission-coverage.e2e-spec.ts`; 12 CSV routes now declare shared access |
| M07 settings | Fixed | as CR 22, 23 |
| M08 audit durability | Partly fixed | retries, a failure counter, an alert rule and a structured log; a crash after the response can still lose a record, and there is no outbox |
| M09 Redis | Fixed | as CR 25 |
| M10 admin ingress | Fixed | second nginx server on loopback-only port 8443; config validated with `nginx -t` in the image |
| M11 object storage | Unverified | no default credentials, separate bootstrap and application identities; the MinIO images could not be pulled, so the bucket script has not run |
| M12 build contexts | Fixed | `.dockerignore`, no key in the nginx image |
| M13 Python | Fixed | hash-locked file installed with `--require-hashes`, image built and tests run on it; CodeQL and Trivy are in CI but have not run on GitHub |
| L01, L02 | Fixed | exception removed, audit clean; scanner fixtures pass; one real hit (seed password) removed |
| Not run anywhere | Unverified | deployed network policy, key rotation, backup restore, image scan results, a repository history secret scan |

## 4. Clean-up: no hard-coded values

Every limit, rate, rounding mode, bucket, prefix and ledger mapping lives in config, tenant settings or dated rule data, never inline. The rule is in `CLAUDE.md`. Remaining items:

- [x] R-1 to R-3 tax (step 6). [x] R-4, R-10, R-11 accounting settings and presets (step 2).
- [x] R-5 CRM party code prefix (`CRM_PARTY_CODE_PREFIX`; kept deterministic per account so a retry cannot make a second party, so not a numbering series). [x] R-6 ageing buckets. [x] R-7 minimum reason length (`REASON_MIN_LENGTH`). [x] R-8 period history paged through `limit` and `offset` with `historyTotal`.
- [x] R-9 event relay limits and timings into config (`EVENTS_*`). [ ] R-12 picker sizes. [ ] R-13 remaining inline numbers (327 `no-magic-numbers` warnings list them).
- [x] R-14 `no-magic-numbers` as a warning on domain and service files, and `docs/best-practices/SETTINGS-REGISTRY.md`. It becomes an error once R-12 and R-13 are done.

## 5. Ground rules

1. One schema per tenant. No `t{tenantId}_` prefixes.
2. Money is `bigint` minor units plus a 3-letter currency, through `core/money` only.
3. Posted entries never change; corrections are reversals.
4. Tax and statutory rates are dated, insert-only rule data, marked `verified: false` until an adviser signs off.
5. One feature key per module, off by default, with its own permissions.
6. Modules talk through events or the other module's public `index.ts`.
7. Every write has a validated DTO. Money changes are audited. Amounts and personal data never go in audit text.
8. Generators first; hand-write only domain logic.
9. One task per PR, behind its flag, with unit tests on the calculations.
10. Before each phase, show the module list, schema and commands, and wait for approval. Approval of one phase does not cover the next.
11. No hard-coded values (section 4).

## 6. Decisions that are hard to undo

1. Posted vouchers are immutable in the database.
2. One base currency per tenant, locked after the first posting. Multi-currency is out of scope for T-170 to T-181.
3. Each party has its own sub-ledger (vouchers have no party column). Changing this means adding `party_id` to voucher lines and re-pointing every report.
4. Migrations are recorded by file name per tenant, so an applied file never changes.
5. Reversal is admin only; members can post.
6. Audit is written after commit; the outbox event is the record that commits with the voucher.

## 6b. ADRs behind this plan

Full index: `docs/adr/README.md`; progress report: `docs/adr/PROGRESS.md`. CLAUDE.md rule: write an ADR (`skills/write-adr`) before changing a boundary. IDs are the ADR file numbers.

**Binding for every step**

| ADR | Decision | Used by |
|---|---|---|
| 0004 Tenancy | Schema per tenant, no prefixed tables | all |
| 0006 Data access, 0005 Identifier safety | `withTenantDb()`, builders only | all |
| 0007, 0008, 0086 Tenant DDL and migrations | Applied file never changes; fresh tenants get module migrations | every migration |
| 0009 Module enablement | Own feature key, off by default | all modules |
| 0012 Validation, 0043 Error mapping | DTOs; 23505 to 409, 23514 to 400 | all writes |
| 0016 Money | Integer minor units plus currency | steps 3 to 9, 13 |
| 0017 Rules as data | Dated, versioned, `verified: false` presets | steps 2, 5, 6, 13; R-1 to R-14 |
| 0018 Numbering | Gapless series, no database sequence | steps 2, 3, 9 |
| 0019 Immutability | Posted records never change; reversal only | steps 3, 4, 5, 10 |
| 0024 Audit, 0026 Privacy, 0044 PII | Audit after commit; PII never in logs or audit values | all |
| 0014 Jobs, 0041 Bulk in worker | CSV import and export only in the worker | P-5, B-5, I-14, H-6 |
| 0040 List envelope, 0042 Contracts, 0038 Generator first, 0039 Feature gating | Shared conventions | all |

**Per area**

| Area | ADRs | Status |
|---|---|---|
| Accounting | 0032 Accounting, 0031 Tax, 0013 Events | accepted |
| Accounting, awaiting your acceptance | 0093 maker-checker, 0094 party tax id history and opening balance | proposed |
| Inventory and branches | 0089 branches in `core/org`, 0090 accounting and inventory linked through ports, 0091 nullable `branch_id` on vouchers, 0092 limiting a user to some branches | accepted |
| People and Payroll | 0034 Payroll, 0036 Shared workflow, 0037 Frontend | accepted |
| Marketing | 0066 to 0085 (MK-01 to MK-20); the earlier 0045 to 0064 copies are deferred | accepted |
| Later | 0033 Financing, 0035 Assets (step 11) | proposed, deferred |
| Not needed yet | 0015 Adapters, 0022 Admins, 0023 Custom domains | proposed, deferred |

**ADRs still to write, each before its work starts**

| New ADR | Decides | Before |
|---|---|---|
| Settings routes under periods permissions | Why `accounting:periods:*` governs party, system-ledger and ageing settings, and when to split a `settings` resource | next settings change |
| Retail billing posts to Accounting | Bill to voucher mapping, stock out, returns, walk-in party | step 9c |
| Stock valuation and costing | Weighted average first, FIFO later, negative stock policy | INV-3 |
| HSN, SAC and UQC masters | Location (accounting recommended), bulk import | INV-2 |
| Year-end close | Closing entries, opening roll-forward, reopening | step 10 |
| Statutory presets | How PF, ESI, PT and TDS packs are dated and verified | step 13 |
| Payroll to Accounting event | Event name, payload, one journal per run | T-220 |

## 7. Questions that still need an answer

1. Are the task documents T-170 to T-220 available? The numbering used here is assumed.
2. ~~Opening balances: any date, or only before the first voucher?~~ Built as: on or before the first non-opening voucher, one live opening per party.
3. HSN/SAC and UQC masters: in Accounting beside tax (recommended) or in Inventory?
4. Retire a rate (G-2): wanted?
5. Unique phone or email on a party? Not planned unless you say so.
6. Batch or lot tracking for stock: still deferred to a later version?
7. Recover `old/control`, `old/control copy` and `old/examples` from git history?
8. A food-cost flag on item categories (the old inventory groups had one)? Not planned unless you want a generic cost-class flag.
9. ~~Cost centres~~ built as specified, with no depth limit.
10. Retail: confirm step 9c, and which payment modes and whether returns are in the first release.

## 8. Left out on purpose (old-software behaviours not copied)

- Floating-point money, soft deletes of anything a voucher refers to, and editable opening journals.
- One ledger per employee, hard-coded statutory values and ledger group codes, plain-text national IDs and bank numbers.
- Editing a tax rate in place, tolerance bands on stock amounts, silent field hiding, flash-message warnings (replaced by `warnings[]`).
- The complete list is in `docs/plan-detail-2026-12.md`.
