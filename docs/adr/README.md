# ADR index

Numbered in the order of `docs/architecture/DECISIONS.md`. Template: `docs/templates/ADR-TEMPLATE.md`. Add new ADRs after the last number.

| # | ID | Area | Status |
|---|---|---|---|
| 0001 | AD-01 | Repository | Adapted |
| 0002 | AD-02 | Layering | Adapted |
| 0003 | AD-03 | Framework | Adopted |
| 0004 | AD-04 | Tenancy | Replaced |
| 0005 | AD-05 | Identifier safety | Adapted |
| 0006 | AD-06 | Data access | Adopted |
| 0007 | AD-07 | Tenant DDL | Replaced |
| 0008 | AD-08 | Tenant migrations | Adapted |
| 0009 | AD-09 | Module enablement | Replaced |
| 0010 | AD-10 | Context | Adapted |
| 0011 | AD-11 | IDs and time | Adapted |
| 0012 | AD-12 | Validation | Replaced |
| 0013 | AD-13 | Events | Adopted |
| 0014 | AD-14 | Jobs | Adapted |
| 0015 | AD-15 | Adapters | Deferred |
| 0016 | AD-16 | Money | Adopted |
| 0017 | AD-17 | Rules as data | Adopted |
| 0018 | AD-18 | Numbering | Adopted |
| 0019 | AD-19 | Immutability | Adopted |
| 0020 | AD-20 | Entitlements | Adapted |
| 0021 | AD-21 | Identity | Adapted |
| 0022 | AD-22 | Platform admins | Deferred |
| 0023 | AD-23 | Custom domains | Deferred |
| 0024 | AD-24 | Audit | Adapted |
| 0025 | AD-25 | Operations | Adapted |
| 0026 | AD-26 | Privacy | Adapted |
| 0027 | AD-27 | Run modes | Adapted |
| 0028 | AD-28 | Releases | Adapted |
| 0029 | AD-29 | Delivery | Adopted |
| 0030 | AD-30 | Large tenants | Adapted |
| 0031 | AD-31 | Tax | Adopted |
| 0032 | AD-32 | Accounting | Adopted |
| 0033 | AD-33 | Financing | Deferred |
| 0034 | AD-34 | Payroll | Adopted |
| 0035 | AD-35 | Assets | Deferred |
| 0036 | AD-36 | Shared workflow | Adapted |
| 0037 | AD-37 | Frontend | Adapted |
| 0038 | BP-01 | Generator first | Adopted |
| 0039 | BP-02 | Feature-key gating | Adopted |
| 0040 | BP-03 | List endpoints | Adopted |
| 0041 | BP-04 | Bulk work in the worker | Adopted |
| 0042 | BP-05 | Shared contracts | Adopted |
| 0043 | BP-06 | Error mapping | Adopted |
| 0044 | BP-07 | Secrets and PII in logs | Adopted |
| 0045 | MK-01 | Marketing | Deferred |
| 0046 | MK-02 | Marketing | Deferred |
| 0047 | MK-03 | Marketing | Deferred |
| 0048 | MK-04 | Marketing | Deferred |
| 0049 | MK-05 | Marketing | Deferred |
| 0050 | MK-06 | Marketing | Deferred |
| 0051 | MK-07 | Marketing | Deferred |
| 0052 | MK-08 | Marketing | Deferred |
| 0053 | MK-09 | Marketing | Deferred |
| 0054 | MK-10 | Marketing | Deferred |
| 0055 | MK-11 | Marketing | Deferred |
| 0056 | MK-12 | Marketing | Deferred |
| 0057 | MK-13 | Marketing | Deferred |
| 0058 | MK-14 | Marketing | Deferred |
| 0059 | MK-15 | Marketing | Deferred |
| 0060 | MK-16 | Marketing | Deferred |
| 0061 | MK-17 | Marketing | Deferred |
| 0062 | MK-18 | Marketing | Deferred |
| 0063 | MK-19 | Marketing | Deferred |
| 0064 | MK-20 | Marketing | Deferred |

## Renumbered saas-starter originals (0065 and up)

The saas-starter ADRs that shared a number with the boilerplate-adapted series (0009, 0038 to 0060) were renumbered here, content unchanged apart from the heading number. Cross references were updated (`0059` SNI became `0087`, `0060` catalog ceiling became `0088`).

| # | ID | Area | Status |
|---|---|---|---|
| 0065 | AD-09 | Pack enablement | Superseded by 0009 |
| 0066 | MK-01 | Marketing | Accepted (saas-starter) |
| 0067 | MK-02 | Marketing | Accepted (saas-starter) |
| 0068 | MK-03 | Marketing | Accepted (saas-starter) |
| 0069 | MK-04 | Marketing | Accepted (saas-starter) |
| 0070 | MK-05 | Marketing | Accepted (saas-starter) |
| 0071 | MK-06 | Marketing | Accepted (saas-starter) |
| 0072 | MK-07 | Marketing | Accepted (saas-starter) |
| 0073 | MK-08 | Marketing | Accepted (saas-starter) |
| 0074 | MK-09 | Marketing | Accepted (saas-starter) |
| 0075 | MK-10 | Marketing | Accepted (saas-starter) |
| 0076 | MK-11 | Marketing | Accepted (saas-starter) |
| 0077 | MK-12 | Marketing | Accepted (saas-starter) |
| 0078 | MK-13 | Marketing | Accepted (saas-starter) |
| 0079 | MK-14 | Marketing | Accepted (saas-starter) |
| 0080 | MK-15 | Marketing | Accepted (saas-starter) |
| 0081 | MK-16 | Marketing | Accepted (saas-starter) |
| 0082 | MK-17 | Marketing | Accepted (saas-starter) |
| 0083 | MK-18 | Marketing | Accepted (saas-starter) |
| 0084 | MK-19 | Marketing | Accepted (saas-starter) |
| 0085 | MK-20 | Marketing | Accepted (saas-starter) |
| 0086 | Tenant DDL generation path (spike T-002) | Platform | Accepted (saas-starter spike) |
| 0087 | SNI-selected certificates and app-driven ACME (spike T-003) | Platform | Accepted (saas-starter spike) |
| 0088 | Catalog ceiling per cluster (spike T-001) | Platform | Accepted (saas-starter spike) |
| 0089 | IV-01 Branches live in `core/org`, not in a feature module | Inventory | Accepted |
| 0090 | IV-02 Accounting and inventory linked synchronously through ports and a registry | Inventory | Accepted |
| 0091 | IV-03 A nullable `branch_id` on the voucher header | Inventory, Accounting | Accepted |
| 0092 | IV-04 Limiting a user to some branches | Org, Accounting | Accepted |
| 0093 | AC-01 Maker-checker for period lock changes | Accounting | Proposed |
| 0094 | AC-02 Party tax identifier history and opening balance | Accounting | Proposed |
| 0095 | AC-03 Cost centres as line allocations | Accounting | Proposed |
| 0096 | AC-04 Bank accounts and reconciliation | Accounting | Proposed |
| 0097 | AC-05 Default branch and voucher backfill | Accounting | Accepted |
| 0098 | IV-04 Stock valuation and costing | Inventory | Proposed |
| 0099 | AC-06 Year-end close | Accounting | Proposed |
| 0100 | AS-01 Fixed assets, finance core | Assets | Proposed |
| 0101 | RT-01 Retail billing posts to Accounting | Retail | Proposed |
| 0102 | PDF Backend PDF engine | Core | Proposed |
| 0104 | LN-01 Loans, mortgages and deposits module | Loans | Proposed |
| 0105 | PE-01 People core profile, identifiers and histories | People | Proposed |
| 0106 | PR-01 Payroll | Payroll | Proposed |
| 0107 | NT-01 Email adapters and per-tenant SMTP | Notifications | Proposed |
| 0108 | RT-02 Retail tills, shifts and cash close | Retail | Proposed |
| 0109 | RT-03 Quotations and orders live in a sales module | Retail, Accounting | Accepted |
| 0110 | RT-04 Issued invoices are corrected by new documents | Retail, Accounting | Accepted |
| 0111 | RT-05 Online payments go through PaymentPort | Retail, Core | Proposed |
| 0112 | RT-06 Offline billing is deferred | Retail, Mobile | Superseded |
| 0113 | RT-07 Multiple businesses: branches inside one tenant | Core, Accounting | Superseded by 0125 |
| 0114 | HR-02 Employees are linked to logins explicitly | People, Core | Proposed |
| 0115 | HR-03 Leave and attendance are separate modules | People, Payroll | Proposed |
| 0116 | HR-04 One shared approval engine | Core, People | Proposed |
| 0117 | HR-05 Employee PII is encrypted; documents have their own store | People, Core | Proposed |
| 0118 | HR-06 Biometric and location capture need consent and are off by default | Attendance, Mobile | Proposed |
| 0119 | HR-07 `people` replaces the `hrms` leftovers | People | Proposed |
| 0120 | HR-08 Later HR areas are separate modules | People | Proposed |
| 0121 | RT-02 Loyalty points and special prices | Retail | Accepted |
| 0122 | RT-03 Payment providers by polling; cash register sessions | Retail | Accepted |
| 0123 | RT-06 Offline billing through a sales outbox | Retail | Proposed |
| 0124 | RT-08 Retail report builder inside retail | Retail | Proposed |
| 0125 | RT-09 Further companies inside a tenant, made of branches | Core, Accounting, Retail | Accepted |
| 0126 | INV-13 Serial and IMEI units | Inventory, Retail | Accepted |
| 0128 | AC-07 Voucher drafts and approval | Accounting | Proposed |
| 0134 | PY Commission reads sales from Retail | Payroll, Retail | Accepted |
| 0135 | Attendance terminals reach the API through a local collector | Attendance | Proposed |
| 0136 | PY Weekly wages are paid on account | Payroll, Attendance | Accepted |
| 0137 | AC Registers read the ledgers; Retail supplies the receipt match | Accounting, Retail | Proposed |
| 0139 | AC Supplier payment batches | Accounting | Proposed |
| 0140 | AC Reversing a depreciation run | Assets, Accounting | Proposed |
| 0141 | AC Input tax credit reversal and reclaim | Accounting | Proposed |
| 0142 | Stand-in approvers and department conditions | Core approvals | Accepted |
| 0143 | Performance is its own module | Performance | Accepted |
| 0144 | Equal GST halves are rounded on their own | Accounting | Proposed |
| 0145 | Open foreign bills are revalued at a period end and taken back the next day | Accounting | Proposed |
