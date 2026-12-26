# HRMS, payroll and attendance checklist

Scope: the 27-section feature list (585 items). Plan: phases H0 to H9 below. Status checked against code on 2026-12-24; nothing was run. Onboarding items updated on 2026-12-25 after tests and a browser walk-through.

`[x]` seen in code (phase `built`). "Missing" with no note means no module, table or endpoint was found in the survey. Unchecked: "Partial" or "Missing". Statutory items marked `[x]` use unverified planning presets and still need adviser sign-off.

Totals: 279 in code, 58 partial, 248 missing.

Paths: `api/` = `apps/api/src/modules/`, `core/` = `apps/api/src/core/`, `web/` = `apps/web/src/modules/`, `mob/` = `apps/mobile/src/modules/`.

## Phases

- H0 Foundations: employee-to-user link, PII encryption
- H1 First People build: documents, designations, grades, addresses, family, probation
- H1b People extras: personal fields, emergency contacts, education, experience, org chart, cost centres, business units, teams, transfers, entities
- H2 Holidays and leave
- H3 Shifts, punches, attendance, regularisation
- H4 Employee and manager self-service
- H5 Payroll and compliance gaps
- H6 Expenses, loans and advances
- H7 Recruitment, onboarding, exit, performance, learning
- H8 Helpdesk, engagement, assets, letters, workflows, reports, security and access
- H9 Integrations, mobile, AI

## Known gaps in existing code

- **G1** Employees have no user-id link; users are matched by email. Blocks self-service; unsafe for payslips and bank data.
- **G2** `hr_identifiers` values (PAN, Aadhaar, bank account) are masked on read; no encryption found.
- **G3** People services check that a branch is usable but apply no user branch access to reads or lists.
- **G4** `gratuityDue` has no caller, so gratuity is accrued but never paid out.
- **G5** No EPS/EPF split, EDLI or admin charges, although `docs/PLAN.md` 17.4 describes them.
- **G6** `web/hrms` calls `/hrms/...` but there is no `hrms` API module; `people` replaced it. `packages/contracts/src/hrms.ts` and ADR 0105-hr-01 are leftovers.
- **G7** Two ADRs are numbered 0105.
- **G8** `docs/adr/PROGRESS.md` still says HRMS is not started.

## 1. Employee Management (Core HRMS)

- [x] **1.1** Centralised employee database (people, built) - `api/employees/employees.controller.ts`. employee list and CRUD.
- [x] **1.2** Employee profiles and employee ID generation (people, built) - `api/people/entities/hr.ts`. hr_profiles with numbered employee code.
- [x] **1.3** Personal information management (people, H1b) - `api/people/personal.service.ts`. date of birth, gender, marital status, personal email.
- [x] **1.4** Contact details and emergency contacts (people, H1b) - `api/people/personal.service.ts`. emergency contacts.
- [x] **1.5** Employee photograph and documents (people, H1) - `api/people/documents.service.ts`. photograph is a document category; files are not encrypted by the app.
- [x] **1.6** Permanent and current address (people, H1) - `api/people/personal.service.ts`.
- [x] **1.7** Educational qualifications (people, H1b) - qualifications with institution, year and marks. `api/people/background.service.ts`.
- [x] **1.8** Professional experience (people, H1b) - earlier employers with dates. `api/people/background.service.ts`.
- [x] **1.9** Employment history (people, H1b) - joining, leaving, rehire, transfer, promotion and later edits, with before and after. `api/people/job-changes.service.ts`.
- [x] **1.10** Department and designation management (people, H1) - `api/people/masters.service.ts`.
- [x] **1.11** Employee grade and hierarchy (people, H1) - `api/people/masters.service.ts`. grades with levels.
- [x] **1.12** Reporting manager assignment (people, built) - `api/employees/employees.controller.ts`. managerId with change history.
- [x] **1.13** Employment type (Full-time, Part-time, Contract, Intern) (people, H1b) - full time or part time beside permanent, contract, intern, consultant. `api/people/entities/hr.ts`.
- [x] **1.14** Joining date and confirmation date (people, H1) - `api/people/profiles.service.ts`.
- [x] **1.15** Probation period management (people, H1) - `api/people/profiles.service.ts`.
- [x] **1.16** Employment status tracking (people, H1b) - confirmed, probation, notice, suspended, left, worked out from dates; suspension does not change pay. `api/people/domain/status.ts`.
- [x] **1.17** Employee transfer and promotion (people, H1b) - transfers and promotions with an effective date; future ones are applied by a worker sweep. `api/people/job-changes.service.ts`.
- [x] **1.18** Employee profile custom fields (people, built) - `api/employees/employees.controller.ts`. employee custom fields.
- [x] **1.19** Document expiry tracking (people, H1) - `api/people/documents.service.ts`. expiry dates and a due list; no reminders (see 18.18).
- [x] **1.20** Employee directory (people, built) - `web/employees/pages/EmployeePage.tsx`. HR-facing list; no self-service directory.
- [x] **1.21** Employee family and dependent details (people, H1) - `api/people/personal.service.ts`.
- [x] **1.22** Bank account information (people, H0) - bank account and code, sealed at rest and masked; a replacement waits for a second person. `api/people/bank-changes.service.ts`.
- [x] **1.23** PAN, Aadhaar and UAN details (people, H0) - PAN, Aadhaar and UAN are separate kinds, format-checked and sealed at rest. `api/people/pii.service.ts`.
- [x] **1.24** Employee asset allocation (people, H1b) - Custodian and custody history, plus the employee's own list and receipt confirmation. `api/assets/my-assets.service.ts`.
- [x] **1.25** Employee notes and remarks (people, H1b) - HR notes behind their own permission; never shown to the employee. `api/people/background.service.ts`.

## 2. Organisation Structure Management

- [x] **2.1** Company management (people, H1b) - further companies are kept in `core/org`; a person belongs to the company of their branch, shown in filters and headcount. `api/people/profiles.service.ts`.
- [x] **2.2** Multiple legal entities (people, H1b) - each payslip is stamped with the company that paid it; payslips, the yearly statement, the tax return and the provident fund return carry that company only, with its own TAN and PAN. Salary cost is still posted to the books in one journal per run, not split by company. `api/payroll/companies.service.ts`.
- [x] **2.3** Multiple branches and locations (people, built) - `core/org/branches.controller.ts`.
- [x] **2.4** Department management (people, built) - `api/departments/departments.controller.ts`.
- [x] **2.5** Designation management (people, H1) - `api/people/masters.service.ts`.
- [x] **2.6** Job roles and grades (people, H1) - job roles and grades as masters on the profile. `api/people/masters.service.ts`.
- [x] **2.7** Reporting hierarchy (people, built) - `api/employees/entities/employee.ts`. manager chain.
- [x] **2.8** Organisation chart (people, H1b) - reporting tree of the people employed today. `api/people/org-views.service.ts`.
- [x] **2.9** Cost centre management (people, H1b) - the profile points to Accounting's cost centres. `api/people/masters.service.ts`.
- [x] **2.10** Business unit management (people, H1b) - business units as a master on the profile. `api/people/masters.service.ts`.
- [x] **2.11** Team management (people, H1b) - teams with a lead and dated membership. `api/people/teams.service.ts`.
- [x] **2.12** Location-wise employee allocation (people, H1b) - branch on the profile, filtered lists including nobody, moves recorded by transfers. `api/people/profiles.service.ts`.
- [x] **2.13** Inter-department transfers (people, H1b) - transfers with an effective date and history. `api/people/job-changes.service.ts`.
- [x] **2.14** Branch-wise employee management (people, H1b) - branch-limited users see only their branches on People and Employees screens; Attendance, Leave and Payroll screens are not limited. `api/people/branch-scope.ts`.
- [x] **2.15** Employee headcount tracking (people, H1b) - current counts by each dimension and month-end totals. `api/people/org-views.service.ts`.

## 3. Recruitment & Applicant Tracking (ATS)

- [ ] **3.1** Job requisition management (recruitment, H7) - Missing.
- [ ] **3.2** Job posting management (recruitment, H7) - Missing.
- [ ] **3.3** Career portal (recruitment, H7) - Blocked: needs your approval for a public, unauthenticated route.
- [ ] **3.4** Candidate database (recruitment, H7) - Missing.
- [ ] **3.5** Resume upload and parsing (recruitment, H7) - Missing.
- [ ] **3.6** Applicant tracking pipeline (recruitment, H7) - Missing.
- [ ] **3.7** Candidate status management (recruitment, H7) - Missing.
- [ ] **3.8** Interview scheduling (recruitment, H7) - Missing.
- [ ] **3.9** Interview panel assignment (recruitment, H7) - Missing.
- [ ] **3.10** Interview feedback (recruitment, H7) - Missing.
- [ ] **3.11** Interview evaluation forms (recruitment, H7) - Missing.
- [ ] **3.12** Candidate communication (recruitment, H7) - Missing.
- [ ] **3.13** Offer letter generation (recruitment, H7) - Partial: offer letters for someone who already has an employee record; missing candidate offers. `api/onboarding/letters.service.ts`.
- [ ] **3.14** Offer acceptance tracking (recruitment, H7) - Missing.
- [ ] **3.15** Background verification (recruitment, H7) - Missing.
- [ ] **3.16** Recruitment analytics (recruitment, H7) - Missing.
- [ ] **3.17** Recruitment source tracking (recruitment, H7) - Missing.
- [ ] **3.18** Referral-based recruitment (recruitment, H7) - Missing.
- [ ] **3.19** Recruitment approval workflow (recruitment, H7) - Missing.
- [ ] **3.20** Candidate-to-employee conversion (recruitment, H7) - Missing.

## 4. Employee Onboarding

- [x] **4.1** Digital onboarding portal (onboarding, H7) - `web/onboarding/`, `api/onboarding/`.
- [x] **4.2** New employee registration (onboarding, H7) - HR creates the employee record and invites them; there is no open self-registration. `api/onboarding/access.service.ts`.
- [x] **4.3** Online information collection (onboarding, H7) - Personal details, address, emergency contacts, ID and bank numbers. `api/onboarding/self.controller.ts`.
- [x] **4.4** Document submission (onboarding, H7) - `api/onboarding/self.controller.ts`.
- [x] **4.5** Document verification (onboarding, H7) - HR approves or rejects each document with a reason. `api/onboarding/reviews.service.ts`.
- [x] **4.6** Aadhaar/PAN collection (people, H0) - PAN, Aadhaar, UAN and PF numbers, encrypted; self-entered values need another person's approval. `api/people/identifiers.service.ts`. Same as 1.23.
- [x] **4.7** Bank details collection (people, H0) - Entered by the new hire, checked by HR, sealed at rest; replacing stored details also waits for a second person. `api/people/bank-changes.service.ts`. Same as 1.22.
- [x] **4.8** Employment agreement generation (onboarding, H7) - Template, issued text, typed-name acceptance, PDF. `api/onboarding/letters.service.ts`.
- [ ] **4.9** Offer letter generation (recruitment, H7) - Partial: offer letters for someone who already has an employee record; missing candidate offers (no recruitment module). `api/onboarding/letters.service.ts`. Same as 3.13.
- [x] **4.10** Appointment letter generation (onboarding, H7) - `api/onboarding/letters.service.ts`.
- [x] **4.11** Policy acknowledgement (onboarding, H7) - Versioned policies with a record of who accepted. `api/onboarding/policies.service.ts`.
- [ ] **4.12** Digital signature integration (onboarding, H7) - Partial: records the typed name, time and IP address; no certified electronic signature provider. Blocked: needs a provider account. `api/onboarding/letters.service.ts`.
- [x] **4.13** Welcome email and notifications (onboarding, H7) - Welcome and task emails when the notifications module is on (delivery needs mail set up); the invitation link is not emailed, HR passes it on. `api/onboarding/events/`.
- [x] **4.14** Employee handbook (onboarding, H7) - Handbook as versioned text that employees accept. `api/onboarding/policies.service.ts`.
- [x] **4.15** Onboarding checklist (onboarding, H7) - `api/onboarding/templates.service.ts`.
- [x] **4.16** Asset allocation (people, H1b) - Custody history, plus the employee's own list and receipt. `api/assets/my-assets.service.ts`. Same as 1.24.
- [x] **4.17** System access provisioning (onboarding, H7) - Invitation to sign in from the joining record, and checklist steps for other access; other systems are not provisioned automatically. `api/onboarding/access.service.ts`.
- [x] **4.18** Induction and orientation scheduling (onboarding, H7) - An induction step becomes a company calendar entry with a time, place and attendees. `api/onboarding/induction.service.ts`.
- [x] **4.19** Probation tracking (people, H1) - `api/people/profiles.service.ts`. Same as 1.15.
- [x] **4.20** Onboarding task assignment (onboarding, H7) - Manager steps are assigned automatically; HR and IT steps are assigned by hand. `api/onboarding/journeys.service.ts`.

## 5. Attendance Management

- [x] **5.1** Daily attendance tracking (attendance, H3) - computed days; nightly worker job
- [x] **5.2** Manual attendance entry (attendance, H3) - administrator adds a punch
- [x] **5.3** Biometric attendance integration (attendance, H3) - terminal register, enrolment with recorded agreement, log file upload and a local collector for ZKTeco/eSSL push (`docs/modules/ATTENDANCE-DEVICES.md`); not tested on real hardware
- [x] **5.4** Face recognition attendance (attendance, H3) - terminal register, enrolment with recorded agreement, log file upload and a local collector for ZKTeco/eSSL push (`docs/modules/ATTENDANCE-DEVICES.md`); not tested on real hardware; the terminal does the face matching
- [x] **5.5** Mobile app attendance (attendance, H3) - punch from the mobile app
- [x] **5.6** GPS-based attendance (attendance, H3) - location kept with consent, off by default
- [x] **5.7** Geofencing-based attendance (attendance, H3) - geofences, optionally required
- [x] **5.8** QR code attendance (attendance, H3) - the door screen shows a rotating QR (needs WEB_URL) that opens the punch page with the code filled in; typing the code still works. `web/attendance/components/DoorCode.tsx`.
- [x] **5.9** Web-based attendance (attendance, H3) - punch from the web
- [x] **5.10** IP-based attendance restrictions (attendance, H3) - allow-list of addresses and ranges
- [x] **5.11** RFID attendance (attendance, H3) - terminal register, enrolment with recorded agreement, log file upload and a local collector for ZKTeco/eSSL push (`docs/modules/ATTENDANCE-DEVICES.md`); not tested on real hardware
- [x] **5.12** Punch-in and punch-out (attendance, H3) - punch in and out
- [x] **5.13** Multiple punch entries (attendance, H3) - punches pair up
- [x] **5.14** First-in and last-out calculation (attendance, H3) - first in and last out
- [x] **5.15** Break time tracking (attendance, H3) - gaps between punches, or the shift break
- [x] **5.16** Working hours calculation (attendance, H3) - worked minutes
- [x] **5.17** Overtime calculation (attendance, H3) - beyond the shift threshold
- [x] **5.18** Late arrival tracking (attendance, H3) - beyond the grace
- [x] **5.19** Early departure tracking (attendance, H3) - beyond the grace
- [x] **5.20** Missing punch management (attendance, H3) - flagged, then corrected by request
- [x] **5.21** Half-day calculation (attendance, H3) - shift half-day threshold
- [x] **5.22** Full-day calculation (attendance, H3) - shift full-day threshold
- [x] **5.23** Weekly off management (attendance, H3) - weekly offs from leave settings
- [x] **5.24** Holiday calendar (attendance, H3) - `api/leave/setup.service.ts`. one tenant-wide calendar.
- [x] **5.25** Shift-based attendance (attendance, H3) - days are judged against the assigned shift
- [x] **5.26** Night shift attendance (attendance, H3) - night shifts
- [x] **5.27** Cross-midnight shift handling (attendance, H3) - punch goes to the shift that claims it
- [x] **5.28** Grace period configuration (attendance, H3) - per shift
- [x] **5.29** Attendance regularisation requests (attendance, H3) - correct-punches request
- [x] **5.30** Attendance correction approvals (attendance, H3) - through the approval engine
- [x] **5.31** On-duty attendance (attendance, H3) - on-duty request
- [x] **5.32** Work-from-home attendance (attendance, H3) - work-from-home request
- [x] **5.33** Outdoor duty tracking (attendance, H3) - outdoor duty request
- [x] **5.34** Field employee attendance (attendance, H3) - located check-ins on days of approved outdoor duty, with consent, kept for the location retention period and seen only with `attendance:locations:read`. No background tracking. `api/attendance/field-checkins.service.ts`.
- [x] **5.35** Real-time attendance dashboard (attendance, H3) - today view counts who is in, out, on leave or not in; refreshed on open
- [x] **5.36** Department-wise attendance reports (attendance, H3) - range summary filtered by department
- [x] **5.37** Employee-wise attendance reports (attendance, H3) - range summary per person
- [x] **5.38** Attendance audit logs (attendance, H3) - audit screen with the punch trail, locks and reopenings; reopening needs a reason and is refused once payroll is approved. `api/attendance/reports.service.ts`.

## 6. Shift & Roster Management

- [x] **6.1** Fixed shift management (attendance, H3) - dated assignment of a fixed shift
- [x] **6.2** Rotational shift management (attendance, H3) - rotation patterns
- [x] **6.3** Flexible shift management (attendance, H3) - flexible shifts have no late or early
- [x] **6.4** General shift configuration (attendance, H3) - shift setup
- [x] **6.5** Day and night shifts (attendance, H3) - a shift may end past midnight
- [x] **6.6** Split shifts (attendance, H3) - two segments
- [x] **6.7** Multiple shift timings (attendance, H3) - multiple named shifts
- [x] **6.8** Employee shift assignment (attendance, H3) - assignment to an employee
- [x] **6.9** Department-wise shift allocation (attendance, H3) - assignment to a department
- [x] **6.10** Branch-wise shift allocation (attendance, H3) - assignment to the branch on the HR profile
- [x] **6.11** Weekly roster planning (attendance, H3) - week grid and roster setting
- [x] **6.12** Monthly roster planning (attendance, H3) - rosters can be set two months at a time; the grid shows a week
- [x] **6.13** Automated shift scheduling (attendance, H3) - generated from a rotation, optionally staggered
- [x] **6.14** Shift swapping requests (attendance, H3) - swap request
- [x] **6.15** Shift change approval (attendance, H3) - shift change and swap go through approval
- [x] **6.16** Temporary shift assignment (attendance, H3) - assignment with an end date
- [x] **6.17** Shift rotation rules (attendance, H3) - cycle with days off and stagger
- [x] **6.18** Shift overlap management (attendance, H3) - a night shift running into the next is refused
- [x] **6.19** Shift allowance configuration (payroll, H5) - set per shift from a date on Payroll settings; each change is a new dated rule. `web/payroll/components/ShiftAllowanceSection.tsx`.
- [x] **6.20** Shift-wise attendance calculation (attendance, H3) - per shift thresholds
- [x] **6.21** Holiday shift management (attendance, H3) - a rostered holiday is judged as a holiday; work counts as extra
- [x] **6.22** Weekly off rotation (attendance, H3) - days off follow the rotation
- [x] **6.23** Shift shortage alerts (attendance, H3) - the nightly sweep emails chosen addresses once for each short shift and day; needs Notifications. `api/attendance/shortage-alerts.service.ts`.

## 7. Leave Management

- [x] **7.1** Leave type configuration (leave, H2) - `api/leave/setup.service.ts`.
- [x] **7.2** Casual leave (leave, H2) - preset via `/leave/types/seed-default`; entitlement is the tenant's accrual policy
- [x] **7.3** Sick leave (leave, H2) - preset via `/leave/types/seed-default`; entitlement is the tenant's accrual policy
- [x] **7.4** Earned leave (leave, H2) - preset via `/leave/types/seed-default`; entitlement is the tenant's accrual policy
- [x] **7.5** Privilege leave (leave, H2) - preset via `/leave/types/seed-default`; entitlement is the tenant's accrual policy
- [x] **7.6** Paid leave (leave, H2) - preset via `/leave/types/seed-default`; entitlement is the tenant's accrual policy
- [x] **7.7** Unpaid leave / LOP (leave, H2) - approved unpaid leave is taken off the payroll run
- [x] **7.8** Maternity leave (leave, H2) - preset via `/leave/types/seed-default`; entitlement is the tenant's accrual policy
- [x] **7.9** Paternity leave (leave, H2) - preset via `/leave/types/seed-default`; entitlement is the tenant's accrual policy
- [x] **7.10** Bereavement leave (leave, H2) - preset via `/leave/types/seed-default`; entitlement is the tenant's accrual policy
- [x] **7.11** Compensatory off (leave, H2) - claim for a worked weekly off or holiday, approved, then credited
- [x] **7.12** Marriage leave (leave, H2) - preset via `/leave/types/seed-default`; entitlement is the tenant's accrual policy
- [x] **7.13** Restricted holidays (leave, H2) - claimed on My leave up to a yearly quota, approved, and a holiday for that person in leave, attendance and pay. `api/leave/holiday-claims.service.ts`.
- [x] **7.14** Optional holidays (leave, H2) - claimed on My leave up to a yearly quota, approved, and a holiday for that person in leave, attendance and pay. `api/leave/holiday-claims.service.ts`.
- [x] **7.15** Leave balance management (leave, H2) - `api/leave/requests.service.ts`.
- [x] **7.16** Leave accrual rules (leave, H2) - monthly or yearly accrual policies, dated; nightly worker job
- [x] **7.17** Monthly and annual leave allocation (leave, H2) - policy-driven accrual plus manual allocation
- [x] **7.18** Leave carry-forward (leave, H2) - year-end close with a cap
- [x] **7.19** Leave encashment (leave, H2) - encashed leave is priced and paid once in payroll
- [x] **7.20** Leave expiry (leave, H2) - carried leave lapses after the policy months; excess over the cap lapses at close
- [x] **7.21** Negative leave balance rules (leave, H2) - `api/leave/requests.service.ts`. per leave type.
- [x] **7.22** Half-day leave (leave, H2) - `api/leave/requests.service.ts`.
- [x] **7.23** Short leave (leave, H2) - `hours` on a type that allows it
- [x] **7.24** Hourly leave (leave, H2) - hours as a part of the configured standard day
- [x] **7.25** Sandwich leave policy (leave, H2) - `api/leave/domain/leave-days.ts`. per leave type.
- [x] **7.26** Leave application (leave, H2) - `api/leave/requests.service.ts`.
- [x] **7.27** Leave cancellation (leave, H2) - `api/leave/requests.service.ts`.
- [x] **7.28** Leave approval workflow (leave, H2) - `api/leave/requests.service.ts`.
- [x] **7.29** Multi-level leave approvals (leave, H2) - approval chains with several steps
- [x] **7.30** Team leave calendar (leave, H2) - team calendar screen (month list)
- [x] **7.31** Leave conflict detection (leave, H2) - approvers see who else in the department or team is away on those dates; it warns and does not block. `api/leave/overview.service.ts`.
- [x] **7.32** Holiday calendar integration (leave, H2) - `api/leave/setup.service.ts`.
- [x] **7.33** Leave reports (leave, H2) - balance report by type with a CSV export. `api/leave/jobs/leave-csv.processor.ts`.
- [x] **7.34** Automatic attendance adjustment (leave, H2) - approved leave sets the day

## 8. Payroll Management

- [x] **8.1** Monthly payroll processing (payroll, built) - `api/payroll/runs.service.ts`.
- [x] **8.2** Weekly payroll processing (payroll, H5) - daily and hourly wages paid each week on account and recovered by the month's run; pay all or chosen people, bank file, wage slip, reversal (ADR 0136). Monthly salaries are not paid weekly, and statutory filing stays monthly
- [x] **8.3** Daily wage payroll (payroll, H5) - daily rate times days counted by the locked attendance month
- [x] **8.4** Hourly wage payroll (payroll, H5) - hourly rate times ordinary hours from the locked attendance month
- [x] **8.5** Salary structure configuration (payroll, built) - `api/payroll/structures.service.ts`.
- [x] **8.6** Employee-wise salary structure (payroll, built) - `api/payroll/structures.service.ts`. append-only assignments.
- [x] **8.7** Grade-wise salary structure (payroll, H5) - payroll: a dated default structure per grade prefills the pay form. `api/payroll/structures.service.ts`.
- [x] **8.8** Department-wise salary structure (payroll, H5) - payroll: a dated default structure per department prefills the pay form; a grade default wins. `api/payroll/structures.service.ts`.
- [x] **8.9** Fixed and variable salary components (payroll, built) - `api/payroll/components.service.ts`. formula components.
- [x] **8.10** Basic salary (payroll, H5) - payroll: shipped as a default earning the tenant can add in one step, then rename, formulate and map to ledgers. `api/payroll/rules/default-components.ts`.
- [x] **8.11** HRA (payroll, H5) - payroll: shipped as a default earning the tenant can add in one step, then rename, formulate and map to ledgers. `api/payroll/rules/default-components.ts`.
- [x] **8.12** Dearness allowance (payroll, H5) - payroll: shipped as a default earning the tenant can add in one step, then rename, formulate and map to ledgers. `api/payroll/rules/default-components.ts`.
- [x] **8.13** Conveyance allowance (payroll, H5) - payroll: shipped as a default earning the tenant can add in one step, then rename, formulate and map to ledgers. `api/payroll/rules/default-components.ts`.
- [x] **8.14** Medical allowance (payroll, H5) - payroll: shipped as a default earning the tenant can add in one step, then rename, formulate and map to ledgers. `api/payroll/rules/default-components.ts`.
- [x] **8.15** Special allowance (payroll, H5) - payroll: shipped as a default earning the tenant can add in one step, then rename, formulate and map to ledgers. `api/payroll/rules/default-components.ts`.
- [x] **8.16** Performance incentives (payroll, H5) - entered per person per month and paid once
- [x] **8.17** Bonus calculation (payroll, H5) - the year is worked out from approved payslips under the dated bonus rule, less bonus already paid, reviewed, then paid once per person with a month's run. `api/payroll/bonus.service.ts`.
- [x] **8.18** Commission calculation (payroll, H5) - salesperson on the retail bill; a dated rate on sales before tax, less returns, each document counted once and added to a month's pay. Retail counter sales only (wholesale Sales documents have no salesperson); one rate for everyone
- [x] **8.19** Overtime payment (payroll, H5) - approved overtime priced at the full-month wage by a dated, unverified rule
- [x] **8.20** Night shift allowance (payroll, H5) - per-shift, per-day amounts from the dated shift_allowance rule, paid on approved attendance
- [x] **8.21** Attendance-based salary calculation (payroll, H5) - payroll pays from the locked attendance month
- [x] **8.22** Leave without pay calculation (payroll, H5) - run reads approved unpaid leave; typed days override it
- [x] **8.23** Arrear calculation (payroll, built) - `api/payroll/adjustments.service.ts`. manual arrear adjustments.
- [x] **8.24** Salary revision (payroll, built) - `api/payroll/structures.service.ts`.
- [x] **8.25** Increment management (payroll, built) - `api/payroll/structures.service.ts`. revision records the increase.
- [x] **8.26** Salary hold and release (payroll, H5) - payroll: one payslip can be held after approval and released; every payslip goes into one bank file only, and a file can be rebuilt. `api/payroll/payments.service.ts`.
- [x] **8.27** Full and final settlement (payroll, H5) - Settlement run: last pay, adjustments, loans, gratuity, unused leave and due date; notice pay is entered as an adjustment. `api/payroll/runs.service.ts`.
- [x] **8.28** Salary advance adjustment (payroll, H5) - the employee asks, their approver decides, payroll pays it from a chosen ledger and it is recovered in monthly instalments; one that does not fit a month waits for the next. `api/payroll/claims.service.ts`.
- [x] **8.29** Loan deduction (payroll, built) - `api/payroll/runs.service.ts`. loan instalment recovery.
- [x] **8.30** Reimbursement adjustment (payroll, H5) - claims with a receipt and a category (which names the expense ledger), approved and then paid with the next run. `api/payroll/claims.service.ts`.
- [x] **8.31** Retroactive payroll adjustments (payroll, H5) - payroll: a supplementary run carries arrears, and pay dated in an earlier month prepares draft corrections, oldest month first. `api/payroll/recalculation.service.ts`.
- [x] **8.32** Payroll preview (payroll, built) - `api/payroll/runs.service.ts`. draft run reviewed before approval.
- [x] **8.33** Payroll approval workflow (payroll, built) - `api/payroll/runs.service.ts`. preparer cannot approve (setting).
- [x] **8.34** Payroll locking (payroll, built) - `api/payroll/runs.service.ts`.
- [x] **8.35** Payroll reprocessing (payroll, built) - `api/payroll/runs.service.ts`. draft re-run; supplementary after approval.
- [x] **8.36** Payslip generation (payroll, built) - `api/payroll/prints/payroll.print.ts`.
- [x] **8.37** Bulk payslip generation (payroll, H5) - Built: all payslips of an approved run as PDF files from the worker; approving a run emails each linked employee that theirs is ready (no amounts), and they download it under Payroll > My payslips. `api/payroll/payslip-notice.handler.ts`.
- [x] **8.38** Salary register (payroll, H5) - payroll: a run exports its salary register, a column per component, built in the worker. `api/payroll/domain/register.ts`.
- [x] **8.39** Payroll audit trail (payroll, H5) - Preparer, approver, timestamps and rule snapshot on each run, and the global audit trail records every payroll write (tested). `api/payroll/runs.service.ts`.
- [x] **8.40** Department-wise payroll reports (payroll, H5) - payroll: run totals by department, as each person was placed when calculated. `api/payroll/domain/breakdown.ts`.
- [x] **8.41** Branch-wise payroll reports (payroll, H5) - payroll: run totals by branch, as each person was placed when calculated. `api/payroll/domain/breakdown.ts`.
- [x] **8.42** Payroll history (payroll, built) - `web/payroll/pages/RunsPage.tsx`. run list and detail.

## 9. Statutory Compliance & Taxation (India)

- [x] **9.1** PF calculation and management (payroll, built) - `api/payroll/domain/statutory.ts`. planning default, unverified.
- [x] **9.2** Employee PF contribution (payroll, built) - `api/payroll/domain/statutory.ts`.
- [x] **9.3** Employer PF contribution (payroll, H5) - payroll: employer provident fund splits into EPF and pension so the two add to the employer total; rates are unverified dated rules. `api/payroll/domain/statutory.ts`.
- [x] **9.4** EPS calculation (payroll, H5) - Pension share with its wage ceiling as its own component; a person can be kept out of the scheme on their pay assignment. `api/payroll/domain/engine.ts`.
- [ ] **9.5** EDLI and applicable administrative charges (payroll, H5) - Partial: has EDLI and administration charge components per person; missing the establishment minimum charge. `api/payroll/domain/statutory.ts`.
- [x] **9.6** UAN management (payroll, H5) - UAN and PF member number as identifiers, sealed when PII encryption is set up. `api/people/identifiers.service.ts`.
- [x] **9.7** ECR preparation (payroll, H5) - Monthly ECR text file from approved runs, with stored provident fund wages; layout unverified against the portal. `api/payroll/ecr.service.ts`.
- [x] **9.8** ESIC calculation (payroll, H5) - ESI with wage ceiling and contribution periods, from dated unverified rules. `api/payroll/slip.service.ts`.
- [x] **9.9** Employee and employer ESIC contributions (payroll, built) - `api/payroll/domain/statutory.ts`. unverified preset.
- [x] **9.10** ESIC IP number management (payroll, H5) - the insurance number is labelled for ESIC, and an approved run downloads a monthly contribution sheet carrying it. The column layout is unverified against the portal. `api/payroll/esi-return.service.ts`.
- [x] **9.11** Professional Tax calculation (payroll, built) - `api/payroll/domain/statutory.ts`.
- [ ] **9.12** State-wise Professional Tax slabs (payroll, H5) - Partial: dated slabs per state entered in Settings (checked for gaps), West Bengal seeded. Missing the other states\' figures, half-yearly states and a different February amount. `api/payroll/domain/pt-slabs.ts`.
- [x] **9.13** TDS on salary calculation (payroll, built) - `api/payroll/domain/tds.ts`. projection, rebate, surcharge, cess.
- [x] **9.14** Income tax regime selection (payroll, built) - `api/payroll/runs.service.ts`. regime per assignment.
- [x] **9.15** Old and new tax regime (payroll, built) - `api/payroll/rules/presets.ts`. unverified preset.
- [x] **9.16** Employee investment declarations (payroll, H5) - Built: each employee declares regime, deductions, rent and earlier-employer figures per tax year; someone else decides every claim; a verified declaration is reopened before it changes. `api/payroll/declarations.service.ts`.
- [x] **9.17** Tax-saving investment proofs (payroll, H5) - Built: employees attach files to each deduction, rent period or earlier-employer claim; the verifier opens them and approves amounts; a cut-off month counts only approved ones. `api/payroll/proofs.service.ts`.
- [x] **9.18** HRA exemption calculation (payroll, H5) - Built: exempt house rent worked month by month from rent periods, city and the tagged allowance; old regime. Rules unverified. `api/payroll/domain/reliefs.ts`.
- [x] **9.19** Section 80C deductions (payroll, H5) - Built: savings claims capped together with own provident fund; old regime. Limit unverified.
- [x] **9.20** Section 80D deductions (payroll, H5) - Built: health premiums, self and parents, with senior limits; old regime. Limits unverified.
- [ ] **9.21** Other eligible exemptions and deductions (payroll, H5) - Partial: extra pension, home loan interest, education loan and professional tax; missing leave travel and other exempt allowances, donations.
- [ ] **9.22** Form 16 generation (payroll, H5) - Partial: an employer salary and tax statement PDF per person and tax year (earnings, deductions, perquisites, relief, taxable pay, tax withheld). The official certificate is issued through the tax portal and is not produced here. `api/payroll/statement.service.ts`.
- [ ] **9.23** Form 12BA (payroll, H5) - Partial: benefits in kind are recorded with value and recovery, taxed without being paid, and listed in the yearly statement; missing the prescribed perquisite statement layout and valuation rules per kind. `api/payroll/perquisites.service.ts`.
- [x] **9.24** Form 24Q data preparation (payroll, H5) - Built: deposits are recorded against months, and a quarter exports deductor, deposit and per-person figures (and the year per person in the last quarter) once deposits match tax withheld and every PAN is known. Figures to key or convert, not the portal file; form and section names unverified. `api/payroll/tds-return.service.ts`.
- [x] **9.25** Labour welfare fund (payroll, built) - `api/payroll/domain/statutory.ts`. unverified preset.
- [ ] **9.26** Gratuity calculation (payroll, H5) - Partial: monthly accrual, payment on exit after the minimum service, and no minimum on death or disablement. Missing fixed-term eligibility (pro-rata; its threshold needs an adviser). `api/payroll/gratuity-exit.ts`.
- [x] **9.27** Bonus compliance (payroll, H5) - accrual, yearly working, and a payment register on screen with the date it is due (Payroll > Bonus). `api/payroll/bonus.service.ts`.
- [x] **9.28** Minimum wage compliance (payroll, H5) - payroll warns on each payslip whose basic wage or rate is below the entered minimum for the person's state and wage category. It does not block approval, and a basic wage set by formula is reported as not checked.
- [x] **9.29** State-wise minimum wage configuration (payroll, H5) - dated rates per state and skill category (`min_wage.<STATE>` rules), entered from Payroll settings. No rates are shipped.
- [ ] **9.30** Applicable labour law compliance (payroll, H5) - Missing.
- [ ] **9.31** Statutory registers (payroll, H5) - Missing.
- [x] **9.32** Compliance due-date reminders (payroll, H5) - PF, ESI and tax deposit dates for approved runs show on the Runs page and are emailed once each to the addresses in payroll settings. Whether a deposit was made is not recorded; professional tax and welfare fund dates are not covered. `api/payroll/compliance.service.ts`.
- [ ] **9.33** Statutory reports and exports (payroll, H5) - Partial: has component totals and payment file; missing statutory formats. `api/payroll/runs.service.ts`.

## 10. Employee Self-Service (ESS)

- [x] **10.1** Employee login portal (people, H0) - `api/employees/employees.service.ts`. logins linked to employees.
- [x] **10.2** Employee mobile application (people, H4) - self-service screens in `mob/`: profile, payslips, leave, punch, requests and announcements; type-checked and bundled, not run on a device
- [x] **10.3** View personal profile (people, H4) - `api/people/my-profile.controller.ts`, People > My profile
- [x] **10.4** Update personal information (people, H4) - own personal details
- [x] **10.5** Update contact details (people, H4) - own phone, address, personal email and emergency contacts
- [x] **10.6** Update bank details with approval (people, H4) - bank account and code only; even the first entry waits for approval
- [x] **10.7** View attendance records (people, H4) - own month
- [x] **10.8** View punch-in/punch-out history (people, H4) - Attendance > Mine, every punch by month
- [x] **10.9** View leave balances (people, H4) - `api/leave/requests.service.ts`.
- [x] **10.10** Apply for leave (leave, H2) - `api/leave/requests.service.ts`.
- [x] **10.11** Track leave approvals (people, H4) - `api/leave/requests.service.ts`.
- [x] **10.12** Request attendance correction (people, H4) - correct-punches request
- [x] **10.13** Apply for regularisation (attendance, H3) - own month
- [x] **10.14** View salary slips (people, H4) - Payroll > My pay
- [x] **10.15** Download salary slips (people, H4) - Payroll > My pay, PDF
- [x] **10.16** View tax deductions (people, H4) - Payroll > My pay: each payslip and the yearly statement
- [x] **10.17** Submit investment declarations (people, H4) - Payroll > My tax
- [x] **10.18** Upload investment proofs (people, H4) - Payroll > My tax
- [x] **10.19** Submit reimbursement claims (expenses, H6) - Payroll > My claims
- [x] **10.20** Apply for salary advance (loans, H6) - salary advance request with approval, Payroll > My claims
- [x] **10.21** View company holidays (attendance, H3) - `api/leave/setup.service.ts`.
- [x] **10.22** View shift schedules (people, H4) - Attendance > Mine, the month's shifts and days off
- [x] **10.23** Download HR documents (people, H4) - own uploads and files HR has shared, in My profile
- [x] **10.24** Raise HR requests (people, H4) - Helpdesk > My requests; HR works them in the HR queue
- [x] **10.25** Submit grievances (people, H4) - Helpdesk; readable only with the grievance permission
- [x] **10.26** Access company policies (people, H4) - Onboarding > My onboarding, linked from Helpdesk > Announcements
- [x] **10.27** View announcements (people, H4) - Helpdesk > Announcements, by date and branch
- [x] **10.28** Employee feedback (people, H4) - feedback raised in Helpdesk, read by HR

## 11. Manager Self-Service (MSS)

- [x] **11.1** Team attendance dashboard (people, H4) - today view and team days
- [x] **11.2** Team leave calendar (leave, H2) - team calendar screen (month list)
- [x] **11.3** Employee leave approvals (leave, H2) - `api/leave/requests.service.ts`.
- [x] **11.4** Attendance correction approvals (attendance, H3) - reporting line, or everyone for administrators
- [x] **11.5** Overtime approvals (people, H4) - overtime is asked for and approved per day; the locked month carries only approved minutes
- [ ] **11.6** Shift assignment (people, H4) - Missing.
- [ ] **11.7** Shift change approvals (people, H4) - Missing.
- [ ] **11.8** Team performance monitoring (people, H4) - Missing.
- [ ] **11.9** Employee information access (people, H4) - Missing.
- [ ] **11.10** Team task assignment (people, H4) - Partial: has task assignment; missing team scoping by reporting manager. `api/tasks/tasks.controller.ts`.
- [ ] **11.11** Employee appraisal reviews (people, H4) - Missing.
- [ ] **11.12** Team headcount reports (people, H4) - Missing.
- [ ] **11.13** Pending approval dashboard (people, H4) - Missing.
- [ ] **11.14** Employee transfer requests (people, H4) - Missing.
- [ ] **11.15** Team payroll summary (permission-controlled) (people, H4) - Missing.

## 12. Expense & Reimbursement Management

- [x] **12.1** Employee expense claims (expenses, H6) - Payroll > My claims: a reimbursement with a receipt, approved and paid with the next run.
- [x] **12.2** Travel expense claims (expenses, H6) - claimed under a category the company adds for travel; no preset categories.
- [x] **12.3** Food and meal reimbursements (expenses, H6) - claimed under a category the company adds for food and meals; no preset categories.
- [x] **12.4** Fuel reimbursements (expenses, H6) - claimed under a category the company adds for fuel; no preset categories.
- [x] **12.5** Mobile and internet reimbursements (expenses, H6) - claimed under a category the company adds for mobile and internet; no preset categories.
- [x] **12.6** Medical reimbursements (expenses, H6) - claimed under a category the company adds for medical; no preset categories.
- [x] **12.7** Business expense claims (expenses, H6) - reimbursement claims with a reason and category.
- [x] **12.8** Expense category management (expenses, H6) - Payroll > Claims: categories with their expense ledger, which can be switched off.
- [x] **12.9** Receipt and invoice upload (expenses, H6) - a receipt is required on every reimbursement claim.
- [ ] **12.10** OCR-based receipt extraction (expenses, H6) - Missing.
- [x] **12.11** Expense policy configuration (expenses, H6) - per category: a receipt is always required, with an optional most-per-claim and most-per-month. No per-grade or per-role policies.
- [x] **12.12** Expense limits (expenses, H6) - optional limits per claim and per person per month on each category (Payroll > Claims).
- [ ] **12.13** Mileage calculation (expenses, H6) - Missing.
- [x] **12.14** Approval workflows (expenses, H6) - claims go through the approvals engine.
- [x] **12.15** Claim rejection and resubmission (expenses, H6) - a rejected claim stays rejected with its history; the employee raises a new one.
- [x] **12.16** Reimbursement tracking (expenses, H6) - the employee sees each claim's status; payroll sees all claims.
- [x] **12.17** Reimbursement through payroll (payroll, H5) - an approved reimbursement is paid, untaxed, with the next run.
- [x] **12.18** Reimbursement reports (expenses, H6) - Payroll > Claims: claims by category, status and currency over a span of months. On screen only, no export.

## 13. Loan & Salary Advance Management

- [x] **13.1** Employee loan creation (loans, built) - `api/loans/loans.controller.ts`.
- [x] **13.2** Salary advance requests (loans, H6) - Payroll > My claims: an employee asks for a salary advance with instalments; it is approved, paid and recovered from pay.
- [x] **13.3** Loan eligibility rules (loans, H6) - each product can cap one loan's amount and how many an employee has open. No service-length or salary-multiple rules.
- [x] **13.4** Loan approval workflows (loans, H6) - a product can require approval; the loan waits in the approvals inbox (Loans > Accounts) and cannot be paid out until approved.
- [x] **13.5** Interest configuration (loans, built) - `api/loans/products.service.ts`.
- [x] **13.6** EMI calculation (loans, built) - `api/loans/domain/loans.ts`.
- [x] **13.7** Monthly salary deductions (loans, built) - `api/payroll/runs.service.ts`.
- [x] **13.8** Loan repayment schedule (loans, built) - `api/loans/loans.controller.ts`.
- [x] **13.9** Outstanding loan balance (loans, built) - `api/loans/loans.controller.ts`.
- [x] **13.10** Early repayment (loans, built) - `api/loans/loans.controller.ts`. prepay.
- [x] **13.11** Loan closure (loans, H6) - a repaid loan closes and downloads a closure letter.
- [x] **13.12** Loan statement (loans, H6) - a statement PDF of the loan and its entries.
- [x] **13.13** Advance salary adjustment (loans, H6) - a paid advance is booked to the advances ledger and recovered by instalments in the runs; what pay cannot bear waits.
- [x] **13.14** Loan reports (loans, H6) - totals by status and currency and the amount past due, on the Accounts page. No export.

## 14. Performance Management

- [x] **14.1** Employee goal setting (performance, H7) - goals set by the employee, a manager or HR, on Performance.
- [x] **14.2** KPI management (performance, H7) - KPIs with a unit, target and weight.
- [x] **14.3** OKR management (performance, H7) - objectives with key results under them.
- [x] **14.4** Performance review cycles (performance, H7) - HR opens a cycle for everyone employed, on Performance > Review cycles.
- [x] **14.5** Annual performance appraisal (performance, H7) - annual cycles.
- [x] **14.6** Half-yearly appraisals (performance, H7) - half-yearly cycles.
- [x] **14.7** Quarterly appraisals (performance, H7) - quarterly cycles.
- [x] **14.8** Self-assessment (performance, H7) - competency ratings and a comment, locked on submit.
- [x] **14.9** Manager assessment (performance, H7) - by the reporting manager at the time the cycle opened. With no manager set, nobody writes it and the review cannot be submitted.
- [x] **14.10** 360-degree feedback (performance, H7) - self, manager, peers and reports, asked for by the manager or HR; the person reviewed sees only an average and unnamed comments.
- [x] **14.11** Peer reviews (performance, H7) - peers asked by the manager or HR.
- [x] **14.12** Competency assessment (performance, H7) - competencies you name, rated in every review.
- [x] **14.13** Performance rating scales (performance, H7) - one scale for the company, editable; a cycle keeps the scale it opened with.
- [ ] **14.14** Performance improvement plans (performance, H7) - Missing.
- [x] **14.15** Goal tracking (performance, H7) - progress recorded with a history; percent from start to target.
- [x] **14.16** Review approval workflow (performance, H7) - sent through the approvals inbox, then released by HR.
- [ ] **14.17** Promotion recommendations (performance, H7) - Missing.
- [ ] **14.18** Increment recommendations (performance, H7) - Missing.
- [ ] **14.19** Performance analytics (performance, H7) - Missing.

## 15. Training & Learning Management (LMS)

- [ ] **15.1** Training programme management (learning, H7) - Missing.
- [ ] **15.2** Course catalogue (learning, H7) - Missing.
- [ ] **15.3** Training calendar (learning, H7) - Missing.
- [ ] **15.4** Employee training assignment (learning, H7) - Missing.
- [ ] **15.5** Online learning modules (learning, H7) - Missing.
- [ ] **15.6** Video-based training (learning, H7) - Missing.
- [ ] **15.7** Document-based training (learning, H7) - Missing.
- [ ] **15.8** Quiz and assessments (learning, H7) - Missing.
- [ ] **15.9** Certification management (learning, H7) - Missing.
- [ ] **15.10** Training completion tracking (learning, H7) - Missing.
- [ ] **15.11** Mandatory compliance training (learning, H7) - Missing.
- [ ] **15.12** Skill development programmes (learning, H7) - Missing.
- [ ] **15.13** Training feedback (learning, H7) - Missing.
- [ ] **15.14** Training attendance (learning, H7) - Missing.
- [ ] **15.15** Training cost management (learning, H7) - Missing.
- [ ] **15.16** Employee skill matrix (learning, H7) - Missing.

## 16. Employee Communication & Engagement

- [x] **16.1** Company announcements (engagement, H8) - Helpdesk > Announcements, company-wide with publish and expiry dates.
- [ ] **16.2** Department-wise announcements (engagement, H8) - Missing.
- [x] **16.3** Branch-wise announcements (engagement, H8) - announcements can be limited to one branch.
- [x] **16.4** Internal notice board (engagement, H8) - employees read current announcements in Helpdesk > Announcements.
- [x] **16.5** Employee directory (people, built) - `web/employees/pages/EmployeePage.tsx`. HR-facing list; no self-service directory. Same as 1.20.
- [ ] **16.6** Birthday reminders (engagement, H8) - Missing.
- [ ] **16.7** Work anniversary reminders (engagement, H8) - Missing.
- [x] **16.8** Company event calendar (engagement, built) - `api/calendar/calendar.controller.ts`. general calendar events.
- [ ] **16.9** Employee polls (engagement, H8) - Missing.
- [ ] **16.10** Surveys and feedback (engagement, H8) - Missing.
- [ ] **16.11** Employee recognition (engagement, H8) - Missing.
- [ ] **16.12** Rewards and badges (engagement, H8) - Missing.
- [ ] **16.13** Employee engagement programmes (engagement, H8) - Missing.
- [ ] **16.14** Internal communication (engagement, H8) - Missing.
- [x] **16.15** Email notifications (integrations, built) - `api/notifications/notifications.service.ts`. Same as 25.9.
- [ ] **16.16** WhatsApp notifications (integrations, H9) - Blocked: needs a WhatsApp Business account (25.7).
- [ ] **16.17** Push notifications (engagement, H8) - Missing.
- [ ] **16.18** SMS notifications (integrations, H9) - Blocked: needs an SMS gateway account (25.8).

## 17. Asset & IT Management

- [x] **17.1** Employee asset allocation (people, H1b) - Custody history, plus the employee's own list and receipt. `api/assets/my-assets.service.ts`. Same as 1.24.
- [ ] **17.2** Laptop and desktop tracking (assets, H8) - Partial: has generic asset register with serial number; missing IT device fields. `api/assets/entities/asset.ts`.
- [ ] **17.3** Mobile device tracking (assets, H8) - Partial: has generic asset; missing mobile-specific fields. `api/assets/entities/asset.ts`.
- [ ] **17.4** SIM card allocation (assets, H8) - Missing.
- [ ] **17.5** ID card management (assets, H8) - Missing.
- [ ] **17.6** Access card management (assets, H8) - Missing.
- [ ] **17.7** Software licence allocation (assets, H8) - Missing.
- [ ] **17.8** Asset issue and return (assets, H8) - Partial: has custodian change; missing issue and return with acknowledgement. `api/assets/assets.controller.ts`.
- [x] **17.9** Asset transfer (assets, built) - `api/assets/assets.controller.ts`. custody history.
- [ ] **17.10** Asset maintenance (assets, H8) - Missing.
- [ ] **17.11** Asset warranty tracking (assets, H8) - Partial: has warranty expiry date; missing alerts. `api/assets/entities/asset.ts`.
- [ ] **17.12** Asset condition tracking (assets, H8) - Partial: has condition field; missing condition history. `api/assets/entities/asset.ts`.
- [ ] **17.13** Asset acknowledgement (assets, H8) - Missing.
- [ ] **17.14** Lost or damaged asset reporting (assets, H8) - Partial: has write-off disposal; missing lost or damaged report. `api/assets/disposals.service.ts`.
- [ ] **17.15** Asset recovery during exit (exit, H7) - Missing. Same as 19.9.
- [x] **17.16** Asset register (assets, built) - `api/assets/assets.controller.ts`.

## 18. Document & Letter Management

- [ ] **18.1** Employee document repository (people, H8) - Missing. documents module is a wiki.
- [ ] **18.2** Document categorisation (people, H8) - Missing.
- [ ] **18.3** Document version management (people, H8) - Partial: has wiki page revisions; missing employee document versions. `api/documents/entities/document-revision.ts`.
- [x] **18.4** Offer letter templates (recruitment, H7) - Offer letter templates. `api/onboarding/letters.service.ts`. Same as 3.13.
- [x] **18.5** Appointment letter templates (onboarding, H7) - a letter type on Onboarding > letter templates, filled from the profile and printed as PDF. The wording is yours to write; no templates are shipped.
- [x] **18.6** Confirmation letters (people, H8) - a letter type on Onboarding > letter templates, filled from the profile and printed as PDF. The wording is yours to write; no templates are shipped.
- [x] **18.7** Promotion letters (people, H8) - a letter type on Onboarding > letter templates, filled from the profile and printed as PDF. The new role or pay is typed in when issuing ({{details}}); it is not read from payroll.
- [x] **18.8** Increment letters (people, H8) - a letter type on Onboarding > letter templates, filled from the profile and printed as PDF. The new role or pay is typed in when issuing ({{details}}); it is not read from payroll.
- [x] **18.9** Transfer letters (people, H8) - a letter type on Onboarding > letter templates, filled from the profile and printed as PDF. The wording is yours to write; no templates are shipped.
- [x] **18.10** Warning letters (people, H8) - a letter type on Onboarding > letter templates, filled from the profile and printed as PDF. The wording is yours to write; no templates are shipped.
- [x] **18.11** Experience certificates (exit, H7) - a letter type on Onboarding > letter templates, filled from the profile and printed as PDF. The wording is yours to write; no templates are shipped.
- [x] **18.12** Relieving letters (exit, H7) - a letter type on Onboarding > letter templates, filled from the profile and printed as PDF. The wording is yours to write; no templates are shipped.
- [x] **18.13** Resignation acceptance letters (people, H8) - a letter type on Onboarding > letter templates, filled from the profile and printed as PDF. The wording is yours to write; no templates are shipped.
- [ ] **18.14** Salary certificates (people, H8) - Missing.
- [x] **18.15** Employment verification letters (people, H8) - a letter type on Onboarding > letter templates, filled from the profile and printed as PDF. The wording is yours to write; no templates are shipped.
- [x] **18.16** Automated document generation (people, H8) - templates are filled from the profile when a letter is issued; issuing is by hand, one person at a time.
- [ ] **18.17** Digital signatures (onboarding, H7) - Blocked: needs a certified e-signature provider (4.12).
- [ ] **18.18** Document expiry reminders (people, H1) - Missing. Same as 1.19.
- [ ] **18.19** Document access permissions (people, H8) - Missing.

## 19. Employee Exit & Full and Final Settlement

- [x] **19.1** Resignation submission (exit, H7) - an employee gives notice from People > My profile.
- [x] **19.2** Resignation approval (exit, H7) - HR approves or rejects on People > Exits; approval records the leaving date. No manager step.
- [x] **19.3** Notice period configuration (exit, H7) - days of notice asked, for the whole company (People > Exits). No per-grade periods.
- [x] **19.4** Notice period tracking (exit, H7) - the last day and the days of notice not served are shown per exit.
- [ ] **19.5** Notice period buyout (exit, H7) - Missing.
- [x] **19.6** Exit interview (exit, H7) - interview notes kept on the exit, seen by HR only. No question form.
- [x] **19.7** Clearance workflow (exit, H7) - each approved exit opens a clearance per configured area.
- [x] **19.8** Department-wise NOC (exit, H7) - clearance areas are yours to name, one per department if wanted.
- [ ] **19.9** IT asset recovery (exit, H7) - Missing.
- [ ] **19.10** Access revocation checklist (exit, H7) - Partial: one "Access revocation" clearance; no list of systems to revoke.
- [x] **19.11** Leave encashment (leave, H2) - encashed leave is priced and paid once in payroll
- [x] **19.12** Salary payable calculation (exit, H7) - a settlement run pays salary up to the leaving date from the locked days.
- [x] **19.13** Pending reimbursement settlement (exit, H7) - approved reimbursements not yet paid go into the settlement; claims still waiting for approval do not.
- [x] **19.14** Loan and advance recovery (exit, H7) - a settlement takes the whole loan balance and waiting instalments, and warns if the pay does not cover it.
- [ ] **19.15** Gratuity calculation (payroll, H5) - Partial: same as 9.26: paid in the final settlement, with death and disablement. Missing the fixed-term case. `api/payroll/gratuity-exit.ts`.
- [ ] **19.16** Notice period deduction (exit, H7) - Missing.
- [x] **19.17** Full and final settlement (payroll, H5) - Same as 8.27. `api/payroll/runs.service.ts`.
- [x] **19.18** Final payslip (exit, H7) - the settlement run's payslip, with its PDF.
- [x] **19.19** Experience certificate (exit, H7) - a letter type on Onboarding > letter templates, filled from the profile and printed as PDF. The wording is yours to write; no templates are shipped.
- [x] **19.20** Relieving letter (exit, H7) - a letter type on Onboarding > letter templates, filled from the profile and printed as PDF. The wording is yours to write; no templates are shipped.
- [x] **19.21** Employee exit analytics (exit, H7) - approved exits counted by month and kind.
- [x] **19.22** Alumni employee database (exit, H7) - People > HR profiles filtered by status "left" lists former employees.

## 20. HR Helpdesk & Grievance Management

- [x] **20.1** Employee HR ticket creation (helpdesk, H8) - Helpdesk > My requests.
- [x] **20.2** Ticket categories (helpdesk, H8) - a fixed list (payroll, leave, attendance, documents, IT, workplace, other); not editable per tenant.
- [x] **20.3** Ticket priority (helpdesk, H8) - HR sets low, normal, high or urgent on a ticket.
- [ ] **20.4** Ticket assignment (helpdesk, H8) - Partial: HR can take or release a ticket; assigning it to someone else is missing.
- [ ] **20.5** HR team assignment (helpdesk, H8) - Missing.
- [x] **20.6** Ticket status tracking (helpdesk, H8) - open, in progress, resolved, closed.
- [x] **20.7** SLA configuration (helpdesk, H8) - clock hours per priority set in Helpdesk > Report; each ticket shows when an answer is due and whether it is overdue. No business-hours calendar.
- [ ] **20.8** Ticket escalation (helpdesk, H8) - Partial: overdue tickets are marked and counted; nothing is escalated or notified automatically.
- [x] **20.9** Internal comments (helpdesk, H8) - internal replies are never sent to the employee.
- [ ] **20.10** Employee attachments (helpdesk, H8) - Missing.
- [x] **20.11** Grievance registration (helpdesk, H8) - raised in Helpdesk as its own kind.
- [x] **20.12** Confidential complaints (helpdesk, H8) - grievances are readable only with the grievance permission, which no default role except owner holds.
- [ ] **20.13** Anonymous feedback (where appropriate) (helpdesk, H8) - Missing.
- [x] **20.14** Complaint resolution workflow (helpdesk, H8) - status moves and replies on the grievance routes.
- [x] **20.15** Employee query history (helpdesk, H8) - an employee sees all their own tickets and replies.
- [x] **20.16** Helpdesk analytics (helpdesk, H8) - Helpdesk > Report: counts by status, priority and category, overdue now and average hours to resolve, for requests and feedback (grievances are left out).

## 21. Workflow & Automation

- [ ] **21.1** Custom approval workflows (core/workflow, H8) - Partial: versioned chains per subject via `/approvals/chains`; no web screen, and only leave submits so far
- [ ] **21.2** Multi-level approvals (core/workflow, H8) - Partial: built in `core/approvals`; chains are configured through the API, no screen
- [ ] **21.3** Department-based approvals (core/workflow, H8) - Partial: chain and step conditions on department; no department-head approver
- [ ] **21.4** Designation-based approvals (core/workflow, H8) - Partial: approve by role or named user; designation not yet used
- [ ] **21.5** Branch-based approvals (core/workflow, H8) - Partial: branch not yet supplied as a condition
- [ ] **21.6** Conditional approval rules (core/workflow, H8) - Partial: built; configured through the API, no screen
- [x] **21.7** Leave approval automation (core/workflow, H8) - leave follows approval chains
- [ ] **21.8** Attendance approval automation (core/workflow, H8) - Missing.
- [ ] **21.9** Payroll approval automation (core/workflow, H8) - Partial: has two-person approval; missing multi-level rules. `api/payroll/runs.service.ts`.
- [x] **21.10** Expense approval automation (core/workflow, H8) - expense claims go through the approvals engine, with chains set up there.
- [ ] **21.11** Employee onboarding automation (core/workflow, H8) - Partial: a checklist creates dated tasks and emails; onboarding is started by hand, not on hire. `api/onboarding/journeys.service.ts`.
- [ ] **21.12** Employee exit automation (core/workflow, H8) - Missing.
- [ ] **21.13** Automated reminders (core/workflow, H8) - Partial: approval reminders only
- [ ] **21.14** Scheduled notifications (core/workflow, H8) - Missing.
- [ ] **21.15** Escalation rules (core/workflow, H8) - Partial: built; configured through the API, no screen
- [ ] **21.16** Custom business rules (core/workflow, H8) - Missing.
- [x] **21.17** Workflow audit history (core/workflow, H8) - append-only `approval_actions`, shown with the request

## 22. Reports & Analytics

- [ ] **22.1** Employee headcount report (reports, H8) - Missing.
- [ ] **22.2** New joiners report (reports, H8) - Missing.
- [ ] **22.3** Employee attrition report (reports, H8) - Missing.
- [ ] **22.4** Employee turnover report (reports, H8) - Missing.
- [ ] **22.5** Department-wise employee report (reports, H8) - Missing.
- [ ] **22.6** Branch-wise employee report (reports, H8) - Missing.
- [ ] **22.7** Attendance summary (reports, H8) - Missing.
- [ ] **22.8** Late arrival report (reports, H8) - Missing.
- [ ] **22.9** Early departure report (reports, H8) - Missing.
- [ ] **22.10** Absenteeism report (reports, H8) - Missing.
- [ ] **22.11** Overtime report (reports, H8) - Missing.
- [ ] **22.12** Leave utilisation report (reports, H8) - Missing.
- [ ] **22.13** Leave liability report (reports, H8) - Missing.
- [ ] **22.14** Payroll summary (reports, H8) - Partial: has per-run summary; missing period and department views. `api/payroll/runs.service.ts`.
- [x] **22.15** Salary register (payroll, H5) - the salary register export of a run.
- [x] **22.16** PF and ESIC reports (reports, H8) - Missing.
- [x] **22.17** TDS reports (reports, H8) - Payroll > Tax returns: the quarter's salary tax figures as a file.
- [ ] **22.18** Professional Tax reports (reports, H8) - Missing.
- [ ] **22.19** Employee cost analysis (reports, H8) - Missing.
- [ ] **22.20** Department-wise salary expenses (reports, H8) - Missing.
- [x] **22.21** Reimbursement reports (reports, H8) - Payroll > Claims report (12.18). On screen only, no export.
- [ ] **22.22** Employee performance reports (reports, H8) - Missing.
- [ ] **22.23** Recruitment funnel reports (reports, H8) - Missing.
- [ ] **22.24** Training reports (reports, H8) - Missing.
- [ ] **22.25** Employee engagement reports (reports, H8) - Missing.
- [ ] **22.26** Full and final settlement reports (reports, H8) - Missing.
- [ ] **22.27** Custom report builder (reports, H8) - Missing.
- [ ] **22.28** Excel, CSV and PDF export (reports, H8) - Partial: has CSV export for employees, people profiles, payment file; missing Excel and PDF for reports. `api/employees/employees.controller.ts`.
- [ ] **22.29** Dashboard with charts and KPIs (reports, H8) - Missing.

## 23. Multi-Company & Multi-Branch Management

- [ ] **23.1** Multiple company management (core/org, H8) - Missing.
- [x] **23.2** Multiple legal entities (people, H1b) - people records follow their branch's company, as do payroll documents and returns (see 2.2). `api/payroll/companies.service.ts`.
- [ ] **23.3** Multiple GST/PAN registrations where applicable (core/org, H8) - Missing.
- [x] **23.4** Multiple branches (core/org, built) - `core/org/branches.controller.ts`.
- [ ] **23.5** Branch-wise employee management (core/org, H8) - Partial: has branch on profile; missing branch scoping in people lists. `api/people/entities/hr.ts`.
- [ ] **23.6** Centralised HR dashboard (core/org, H8) - Missing.
- [ ] **23.7** Company-specific payroll configuration (core/org, H8) - Missing.
- [ ] **23.8** Branch-specific attendance policies (core/org, H8) - Missing.
- [ ] **23.9** Location-based holidays (core/org, H8) - Missing.
- [ ] **23.10** Location-based shifts (core/org, H8) - Missing.
- [ ] **23.11** Company-specific leave policies (core/org, H8) - Missing.
- [ ] **23.12** Inter-company employee transfers (core/org, H8) - Missing.
- [ ] **23.13** Consolidated reports (core/org, H8) - Missing.
- [ ] **23.14** Company-wise access restrictions (core/org, H8) - Partial: has user branch access service; missing use in people and payroll. `core/org/branch-access.service.ts`.
- [ ] **23.15** Centralised employee directory (core/org, H8) - Partial: has one directory per tenant; missing cross-company view. `api/employees/employees.controller.ts`.

## 24. Security & Access Management

- [x] **24.1** Role-based access control (core, built) - `core/rbac/permissions.ts`.
- [ ] **24.2** Custom roles and permissions (core, H8) - Partial: has owner, admin, member, viewer; missing custom roles. `packages/contracts/src/rbac.ts`.
- [ ] **24.3** HR administrator role (core, H8) - Missing.
- [ ] **24.4** Payroll administrator role (core, H8) - Missing.
- [ ] **24.5** Attendance manager role (core, H8) - Missing.
- [ ] **24.6** Department manager role (core, H8) - Missing.
- [ ] **24.7** Employee role (core, H8) - Missing.
- [ ] **24.8** Branch administrator role (core, H8) - Missing.
- [ ] **24.9** Field-level permissions (core, H8) - Partial: has separate permission for identifiers, masked values; missing general field-level rules. `api/people/identifiers.service.ts`.
- [ ] **24.10** Salary information restrictions (core, H8) - Partial: has payroll permissions; missing salary masking by role. `api/payroll/payroll.controller.ts`.
- [ ] **24.11** Sensitive document access control (core, H8) - Missing.
- [x] **24.12** Multi-factor authentication (core, built) - `core/auth/auth.controller.ts`. TOTP two-factor.
- [ ] **24.13** Single sign-on (core, H8) - Blocked: needs the identity provider to support and a test application there.
- [ ] **24.14** Login history (core, H8) - Missing.
- [ ] **24.15** Device management (core, H8) - Missing.
- [ ] **24.16** IP restrictions (core, H8) - Missing.
- [ ] **24.17** Audit logs (core, H8) - Partial: has audit trail and export; missing coverage check for HR actions. `core/audit/audit-trail.controller.ts`.
- [ ] **24.18** Data encryption (core, H0) - Partial: identifiers sealed at rest; documents and other personal fields are not encrypted by the app. `api/people/pii.service.ts`.
- [ ] **24.19** Automated database backups (core, H8) - Missing.
- [ ] **24.20** Data retention policies (core, H8) - Missing.
- [ ] **24.21** Session management (core, H8) - Partial: has rotating refresh tokens and logout; missing session list and remote sign-out. `core/auth/auth.controller.ts`.

## 25. Integrations & Hardware Support

- [x] **25.1** Biometric attendance devices (attendance, H3) - terminal register, enrolment with recorded agreement, log file upload and a local collector for ZKTeco/eSSL push (`docs/modules/ATTENDANCE-DEVICES.md`); not tested on real hardware
- [ ] **25.2** ZKTeco integration (integrations, H9) - Partial: attendance terminals read the ZKTeco push format and log files (`docs/modules/ATTENDANCE-DEVICES.md`); never run on real hardware.
- [ ] **25.3** eSSL integration (integrations, H9) - Partial: as 25.2, for eSSL; never run on real hardware.
- [x] **25.4** RFID devices (attendance, H3) - terminal register, enrolment with recorded agreement, log file upload and a local collector for ZKTeco/eSSL push (`docs/modules/ATTENDANCE-DEVICES.md`); not tested on real hardware
- [x] **25.5** Face recognition devices (attendance, H3) - terminal register, enrolment with recorded agreement, log file upload and a local collector for ZKTeco/eSSL push (`docs/modules/ATTENDANCE-DEVICES.md`); not tested on real hardware; the terminal does the face matching
- [ ] **25.6** GPS attendance integration (attendance, H3) - Partial: consented location on web punches; no third-party GPS integration
- [ ] **25.7** WhatsApp Business API (integrations, H9) - Blocked: needs a WhatsApp Business account and its credentials.
- [ ] **25.8** SMS gateway (integrations, H9) - Blocked: needs an SMS gateway account and its credentials.
- [x] **25.9** Email integration (integrations, built) - `api/notifications/notifications.service.ts`.
- [ ] **25.10** Accounting software integration (integrations, H9) - Partial: has payroll journal posted to Accounting; missing external accounting export. `api/payroll/runs.service.ts`.
- [ ] **25.11** Tally integration (integrations, H9) - Missing.
- [ ] **25.12** Banking and payout APIs (integrations, H9) - Blocked: needs a banking or payout provider account.
- [ ] **25.13** Salary disbursement integration (integrations, H9) - Partial: has generic bank CSV; missing bank-specific formats and payout API. `api/payroll/payroll.controller.ts`.
- [ ] **25.14** Payment gateway integration (integrations, H9) - Blocked: needs a payment gateway account.
- [ ] **25.15** E-signature integration (onboarding, H7) - Blocked: needs a certified e-signature provider (4.12).
- [ ] **25.16** REST API (integrations, H9) - Partial: has REST API with Swagger decorators; missing public API keys. `apps/api/src/main.ts`.
- [ ] **25.17** Webhooks (integrations, H9) - Partial: has outbound webhook job; missing subscriptions, signing, retries per event. `api/notifications/notifications.service.ts`.
- [ ] **25.18** Third-party application integration (integrations, H9) - Missing.

## 26. Mobile Application

- [x] **26.1** Employee mobile app (mobile, H9) - see 10.2; document upload, shifts and tax screens are web only; not run on a device
- [ ] **26.2** HR administrator mobile app (mobile, H9) - Missing.
- [ ] **26.3** Manager mobile app (mobile, H9) - Missing.
- [x] **26.4** Mobile punch-in/punch-out (attendance, H3) - mobile punch; type-checked, not run on a device
- [ ] **26.5** GPS attendance (attendance, H3) - Partial: the API accepts a consented location; the app needs expo-location to send it
- [ ] **26.6** Geofencing (attendance, H3) - Partial: same as 26.5
- [ ] **26.7** Face verification (attendance, H3) - Missing. pending plan decision 6. Same as 5.4.
- [x] **26.8** Mobile leave application (leave, H2) - mobile balances, apply and withdraw; type-checked, not run on a device
- [ ] **26.9** Mobile attendance correction (mobile, H9) - Missing.
- [x] **26.10** Payslip access (mobile, H9) - mobile payslip list and PDF share; not run on a device
- [ ] **26.11** Expense submission (expenses, H6) - Missing. Same as 12.1.
- [ ] **26.12** Document upload (mobile, H9) - Missing.
- [ ] **26.13** Approval notifications (mobile, H9) - Missing.
- [ ] **26.14** Shift schedule access (mobile, H9) - Missing.
- [x] **26.15** Company announcements (mobile, H9) - mobile announcements; not run on a device
- [ ] **26.16** Employee directory (mobile, H9) - Partial: has employee list; missing self-service directory. `mob/employees`.
- [ ] **26.17** Offline attendance capture with synchronisation (mobile, H9) - Missing.

## 27. Advanced AI Features

- [ ] **27.1** AI-powered resume screening (ai, H9) - Missing.
- [ ] **27.2** AI candidate matching (ai, H9) - Missing.
- [ ] **27.3** Automated job description generation (ai, H9) - Missing.
- [ ] **27.4** AI attendance anomaly detection (ai, H9) - Missing.
- [ ] **27.5** Attendance pattern analysis (ai, H9) - Missing.
- [ ] **27.6** AI payroll anomaly detection (ai, H9) - Missing.
- [ ] **27.7** Automated payroll reconciliation (ai, H9) - Missing.
- [ ] **27.8** AI-powered HR chatbot (ai, H9) - Missing.
- [ ] **27.9** Natural language HR queries (ai, H9) - Missing.
- [ ] **27.10** AI employee attrition prediction (ai, H9) - Missing.
- [ ] **27.11** Employee engagement analysis (ai, H9) - Missing.
- [ ] **27.12** AI performance insights (ai, H9) - Missing.
- [ ] **27.13** Automated HR document generation (ai, H9) - Missing.
- [ ] **27.14** OCR-based document extraction (ai, H9) - Missing.
- [ ] **27.15** Automated payslip explanation (ai, H9) - Missing.
- [ ] **27.16** Workforce demand forecasting (ai, H9) - Missing.
- [ ] **27.17** AI-powered workforce analytics (ai, H9) - Missing.
