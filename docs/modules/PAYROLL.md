# Payroll Statutory Model — Archetypes (`libs/payroll-core`)

Jurisdiction-neutral. The payroll engine (pipeline in PLAN.md §17.2) evaluates **statutory component archetypes** whose parameters come from dated rule sets in a rule pack selected per legal entity (and optionally per work location / employee category).

> All numbers below are illustrative sample-pack parameters. Verify with a qualified payroll/labour adviser before activating a rule pack.

## 1. Wage definitions (data)

A rule pack defines one or more **wage bases**, each a selector over component flags:

```yaml
kind: wage-definition
bases:
  CONTRIBUTION_WAGE: { include: [tag:basic, tag:cost-of-living, tag:retaining], exclude: [] ,
                       exclusionCapRule: { excludedTags: [housing, conveyance, overtime, bonus, employer-retirement],
                                           maxExcludedPctOfRemuneration: 50 } }     # excess added back
  TAXABLE_WAGE:      { include: [taxable:true] }
  SERVICE_BENEFIT_WAGE: { include: [tag:basic] }                                   # e.g. basic only
  GROSS:             { include: [countsInGross:true] }
```
`statutory_wage = max(R − X, (1 − cap) × R)` when an exclusion cap rule exists (generic form of a "50 % wage rule").

## 2. Archetypes

| Code | Archetype | Parameters | Formula |
|---|---|---|---|
| **S1** | Flat-rate contribution with wage ceiling | base, employee rate, employer rate, monthly ceiling, option "contribute on actual", min/max amount, rounding | `ee = round(rate_ee × min(base, ceiling))`; employer may be split into sub-funds (`split: [{fund, rate, ceiling, max}]`) with remainder rule |
| **S2** | Contribution with **annual** wage base cap | base, rates, annual cap, YTD tracking | `taxable = max(0, min(base, cap − ytd_base))` |
| **S3** | Employee-only additional rate above annual threshold | threshold, rate | applies to YTD wages above threshold; no employer match |
| **S4** | Eligibility-ceiling contribution with contribution periods | eligibility ceiling on gross, ee/er rates, periods (e.g. two 6-month periods), "coverage continues to period end" flag, rounding UP | eligible if gross ≤ ceiling at period start |
| **S5** | Slab amount (regional employment tax) | slabs on gross (monthly or half-yearly), special month amount, annual max, region from work location | lookup |
| **S6** | Fixed welfare fund | ee/er fixed amounts, frequency | fixed |
| **S7** | Banded employer rate by salary + third-party share | eligible employee categories (e.g. citizenship flag), contribution salary fixed at a reference month each year or monthly actual (flag), ee rate, er rate by band, third-party share by band, salary floor/cap | e.g. ee 11 %, er 12.5 % below band / 15 % at or above band with 2.5 % third-party share below band |
| **S8** | Employer-only unemployment tax with wage base and credit | wage base per employee per year, gross rate, max credit, regional rates | `er = (gross_rate − credit) × min(ytd, base)` |
| **S9** | Accrued service/end-of-service benefit — **days-per-year tiered** | wage base (often basic only), daily divisor (30), tiers `[{upToYears:5, days:21}, {days:30}]`, minimum service, cap (e.g. 2 years' wage), partial-year proration, resignation reduction table (optional), payment deadline days | `Σ tier_days × years_in_tier × daily_wage`, capped |
| **S10** | Accrued service benefit — **fraction-per-year** | wage base, numerator/denominator (e.g. 15/26), minimum years, rounding of service (≥ 6 months rounds up), cap amount, pro-rata for fixed-term after N years | `wage × num/den × completed_years`, capped |
| **S11** | Statutory bonus | eligibility wage ceiling, calc-wage ceiling (max of floor and minimum wage), min/max % , minimum days worked | `calc_wage × pct × months` |
| **S12** | Leave encashment | wage base, divisor (26/30/actual), caps | `days × wage / divisor` |
| **S13** | Overtime | multiplier(s) by day type, hourly divisor (days × hours), block size, caps | `(min/60) × hourly × multiplier` |

## 3. Income tax withholding (W-archetypes)

| Code | Method | Parameters |
|---|---|---|
| **W1** | **Annualised projection** (recomputed every run) | regimes[] each with slabs, standard deduction, rebate (limit, max, marginal relief), surcharge bands with marginal relief, cess %, deductions catalogue (caps, proof rules), exemptions catalogue (e.g. housing allowance formula `min(a, b − x%·c, y%·c)` with location class), month spreading, last month absorbs remainder, no negative withholding |
| **W2** | **Per-period tables / percentage method** | pay frequency, filing status, allowance/adjustment inputs from employee certificate (other income, deductions, credits, extra withholding), annual brackets by status, standard deduction by status, supplemental wage flat rate (and higher rate above a threshold) |
| **W3** | **Flat final withholding** | rate, threshold |
| **W4** | **No personal income tax** | engine skips withholding; still produces annual earnings statement |

Generic W1 algorithm:
```text
projected = YTD_taxable + current + remaining_months × expected_monthly + known_one_offs + prior_employer_income
taxable   = max(0, projected − regime.deductions(verified|declared before cutoff) − regime.standardDeduction)
slab_tax  = Σ_slabs rate_i × clamp(taxable − lower_i, 0, upper_i − lower_i)        (Rational, round once)
tax       = apply rebate (with marginal relief) → surcharge (with marginal relief) → cess
this_month= max(0, round(mode)((tax − withheld_ytd − prior_employer_withheld) / months_remaining_incl_current))
```
Generic W2 algorithm:
```text
annual_wage = period_wage × periods_per_year + other_income − deductions_adjustment
taxable     = max(0, annual_wage − standard_deduction[status])
annual_tax  = brackets[status](taxable) − credits
per_period  = max(0, round(mode)(annual_tax / periods_per_year)) + extra_withholding
```
Sample W2 pack parameters: standard deduction 16,100 (single) / 32,200 (joint); S2 social contribution 6.2 % + 6.2 % on wages to 184,500; S1-style health contribution 1.45 % + 1.45 % with no cap; S3 additional 0.9 % above 200,000 employee-only.

## 4. Payment files and filings (adapters, not code)

- `SalaryPaymentFilePort`: bank bulk-payment formats and **wage-protection** formats (mandated salary information files with employer ID, employee ID, bank routing ID, fixed/variable pay, leave days). Drivers per format; fixtures per driver.
- `StatutoryFilingPort`: contribution return files, withholding statements, annual employee earnings/tax certificates, information returns for contractors. Each defined in a rule pack as `filing-definition` (fields → query) with a renderer driver.

## 5. Data model notes

- Statutory enrolment per employee: `hr_employee_statutory(employee_id, archetype_code, rule_set_code, enrolled bool, params jsonb, effective_from)`.
- Identifiers: `hr_employee_identifiers(employee_id, identifier_type, value_enc|token|hash, last4, key_version)`; identifier types defined in rule pack (format regex, checksum, mask, storage policy). Policy default: national IDs stored as **token** only.
- Employer registrations: `hr_entity_registrations(entity_id, scheme_code, registration_no_enc, jurisdiction_code, effective_from)`.
- Salary components carry `tags text[]` and `statutory_flags jsonb` keyed by archetype code.
- `hr_rule_sets.kind` is an open string validated against the archetype registry.
- Tax declarations use `regime_code` from the rule pack; annual certificates in `hr_annual_certificates(certificate_code)`.
- Service-benefit provisions in `hr_service_benefit_provisions(archetype_code)`.

## 6. Tests

- ≥ 60 golden payslips **per rule pack** covering: ceilings, cap crossing mid-year (S2), threshold crossing (S3), eligibility edge exactly at ceiling (S4), slab boundaries (S5), band boundary (S7), mid-month join/exit, LOP, arrears, bonus month, loan EMI, final settlement with S9/S10, negative-net handling, both W1 regimes or W2 statuses.
- Property tests: net = earnings − deductions; payslip lines sum; allocation exact; recomputation idempotent; `rule_snapshot` reproduces identical output.

## 7. Pre-integrated payroll presets

Presets are shipped rule packs under `rules/presets/payroll-*`, immutable, customised by cloning. Each ships golden payslips. Parameters are defaults to verify with an adviser.

| Preset | Archetype | Pre-configured parameters |
|---|---|---|
| **PF** (`payroll-pf`) | S1 | Wage base = statutory wage (basic + DA + retaining, with exclusion-cap rule); employee 12 %; employer 12 % split into **EPS 8.33 % of min(wage, ceiling)** (max amount) and **EPF = employer 12 % − EPS**; **EDLI 0.5 %** of capped wage (max amount); **admin charges** 0.5 % (minimum per establishment) as employer cost; wage ceiling 15,000/month with "contribute on actual wages" option; **VPF** employee voluntary % (no employer match); rounding to nearest whole unit per share |
| **ESI** (`payroll-esi`) | S4 | Eligibility if gross ≤ 21,000/month (higher ceiling for persons with disability); employee 0.75 %, employer 3.25 %; two six-month contribution periods with coverage continuing to period end; overtime inclusion flag; round **up** to next whole unit |
| **PT** (`payroll-pt`) | S5 | Region slab tables keyed by work location; **WBPT** preset: up to 10,000 nil · 10,001–15,000 → 110 · 15,001–25,000 → 130 · 25,001–40,000 → 150 · above 40,000 → 200 (verify against the latest notification); annual cap 2,500; special-month amount option; **custom PT slabs** via the slab editor (T-213c) |
| **LWF** (`payroll-lwf`) | S6 | Employee and employer fixed amounts by region; monthly / half-yearly / annual frequency |
| **Gratuity** (`payroll-gratuity`) | S10 | 15/26 × last statutory wage × completed years; ≥ 5 years (pro-rata rule for fixed-term); > 6 months rounds up; cap 20,00,000 (configurable); monthly provision |
| **Bonus** (`payroll-bonus`) | S11 | Eligibility wage ≤ 21,000/month; calc wage = min(wage, max(7,000, minimum wage)); 8.33 %–20 %; ≥ 30 working days |
| **Mediclaim** (`payroll-mediclaim`) | S14 | see below |
| **End-of-service (days-per-year)** (`payroll-eosb-days`) | S9 | 21 days basic per year for years 1–5, 30 days thereafter; daily = basic/30; cap two years' wage; ≥ 1 year service; partial-year pro-rata |

### S14. Health-insurance (mediclaim) premium archetype

| Parameter | Meaning |
|---|---|
| `policy` | insurer, policy number, policy period, plan, sum-insured tiers |
| `coverage` | self / self + spouse / family (N members) / parents (top-up); premium per tier |
| `premiumMode` | `monthly` (fixed monthly deduction) or `annual-amortised` (annual premium spread across remaining policy months with `allocate()`) |
| `split` | employee %, employer %, or fixed amounts per tier |
| `joinExit` | proration by remaining months; recovery of unamortised employee share at exit (on/off) |
| `employerTreatment` | employer share → payroll cost; taxable benefit flag from rule pack |
| `taxDeduction` | employee-paid premium mapped to a declaration section code from the rule pack (with cap); auto-fills declarations; prevents double claims |
| `enrolment` | open-enrolment window, life events (marriage, child birth) to change tier mid-year |

Formula (annual-amortised): `instalments = allocate(employee_share_annual, months_remaining weights)`; Σ instalments = employee share exactly.

## Weekly wages and commission

See ADR 0136 (weekly pay on account) and ADR 0134 (commission from Retail sales).

Weekly pay: work out a finished week, pay everything prepared or only the ticked rows, then make the bank file for
the bank ledger they were paid from (cash is left out) and give wage slips. A wrong payment is reversed from its row and the week worked out again. Once an approved run has taken
a payment back, correct it with an arrear instead.
