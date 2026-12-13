# Tax Engine — Tax Types and Archetypes (`libs/tax-engine`)

Jurisdiction-neutral. The engine knows **tax archetypes**; a *rule pack* supplies the jurisdictions, rates, thresholds, document rules and return layouts. Nothing in code names a country, a tax authority, a form number or a local tax name. Display names come from rule packs and i18n.

> All numeric examples are illustrative parameters for sample rule packs. Verify every value with a qualified tax adviser before activating a rule pack for real tenants.

## 1. Concepts

| Concept | Meaning |
|---|---|
| **Jurisdiction** | Opaque code (`J-001`, `J-001/R-07`) with optional parent, forming a tree (nation → region → locality → special district). Has timezone, currency, locale defaults. |
| **Tax registration** | A legal entity's registration in a jurisdiction for a tax type: `registration_no`, `identifier_type`, `scheme` (`regular`, `simplified/composition`, `group`), effective dates. |
| **Tax type** | An archetype instance in a rule pack: `code`, `archetype`, `components[]`, `rateClasses[]`, rules. |
| **Tax component** | A separately reported/payable part of a tax (e.g. a central part and a regional part, or state + county + city layers). |
| **Rate class** | `standard`, `reduced-n`, `zero`, `exempt`, `out-of-scope`, `special-n` (e.g. luxury/sin band), with dated rates. |
| **Tax code / product taxability code** | Maps goods/services (by classification code such as a harmonised commodity or service code) to a rate class per jurisdiction. |
| **Determination** | Decides *which* taxes, components, jurisdictions and rate classes apply to a line. |
| **Calculation** | Computes amounts from base, rate, rounding rules (see [MONEY.md](../architecture/MONEY.md)). |
| **Tax line** | Persisted result: `(document_line_id, tax_type, component, jurisdiction, rate_class, rate_bp, base, amount, recoverable, reverse_charge, rule_set_version)`. |

## 2. Archetypes

### A1. Multi-stage consumption tax with input credit ("VAT-style")
- Charged at each stage; buyer recovers **input tax** against **output tax**.
- **Single-component** variant: one rate per class; one payable.
- **Split-component** variant: for supplies *within* one sub-jurisdiction, the tax is split into two (or more) components payable to different authorities; for supplies *between* sub-jurisdictions a single *integrated* component applies. Determination input: supplier sub-jurisdiction, **place of supply** sub-jurisdiction.
- **Rate classes** (sample): standard, reduced, zero-rated (credit allowed), exempt (no credit), out-of-scope, special high band. Sample split-component pack: 0 / 5 / 18 / 40 %. Sample single-component pack: 0 / 5 %.
- **Place-of-supply rules**: goods (delivery location / start of movement), services (default: recipient location for registered buyers, supplier location otherwise; overrides for immovable property, events, transport, electronic services to consumers).
- **Reverse charge**: buyer self-assesses output tax and claims input tax (imports of services, notified domestic categories). Invoice shows zero tax with a reverse-charge annotation.
- **Input credit eligibility**: `eligible`, `ineligible`, `blocked` (rule list), apportionment for mixed taxable/exempt use (ratio method), capital goods adjustment period.
- **Credit utilisation matrix** (split variant): configurable ordered matrix saying which credit component may offset which liability component, e.g. integrated → integrated, then part A, then part B; part A → part A, then integrated (never part B). Stored as data.
- **Additional levies**: cess/surcharge on top of base tax, computed on base or on tax.
- **Registration thresholds**: mandatory and voluntary turnover thresholds over rolling 12 months or financial year.
- **Returns**: periodic (monthly/quarterly), due *N* days after period end; boxes defined by data (`returnDefinition.boxes[] = { code, label, query: filters over tax lines, region dimension? }`); some regimes require region-wise breakdown of standard-rated supplies.
- **Late payment interest / penalties**: rate × days / year basis from rule set.

### A2. Single-stage retail sales and use tax ("sales-tax-style")
- Charged only on sale to the end user; **no input credit**; resellers present **exemption/resale certificates**.
- **Stacked jurisdictions**: rate = Σ layers (region + county + city + special districts) resolved from the **ship-to address** (destination-based) or seller location (origin-based, rule per jurisdiction).
- **Nexus**: physical (office, employee, inventory) and **economic** (revenue ≥ threshold and/or transaction count ≥ threshold over a measurement period: previous/current calendar year or rolling 12 months). Sample: revenue threshold 100,000; some jurisdictions revenue-only, some "revenue OR count".
- **Product taxability**: per-jurisdiction rules (clothing, food, digital goods, SaaS) by product tax code.
- **Marketplace facilitator** rules: marketplace collects instead of seller.
- **Use tax**: buyer accrues tax on untaxed purchases.
- **Sourcing for services/digital**: rule per jurisdiction.
- Returns per jurisdiction with varying frequency; filing calendars.

### A3. Withholding tax on payments ("deducted-at-source")
- Payer deducts tax from a payment and deposits it; payee receives a certificate.
- **Sections/categories** with: rate, higher rate when payee identifier missing, single-payment threshold, aggregate annual threshold, applicability trigger (`on_payment`, `on_credit`, `earlier_of`), base (gross or excluding indirect tax).
- **Threshold crossing**: deduct on the payment that crosses the aggregate threshold for the full aggregate or only the excess (rule flag).
- **Rounding**: often to whole unit (rule).
- **Deposits** (challans/remittances) and **quarterly/annual statements**, **certificates**.
- **Information reporting** variant (no deduction, report only): annual payee statements when payments to a payee exceed a threshold (sample: 2,000 per year, indexed); backup withholding at a flat rate when payee ID is missing.

### A4. Collected-at-source tax
- Seller collects an additional tax from the buyer on specified goods/thresholds; mirrored rules of A3.

### A5. Excise / specific duty
- Per-unit (`amount per unit of measure`) or ad valorem; may form part of the base for A1.

### A6. Corporate income tax (entity level, computed in accounting)
- **Banded rates**: e.g. 0 % up to a threshold band, standard rate above (sample: 0 % to 375,000; 9 % above).
- **Special regimes**: qualifying-zone entities with a de-minimis test (non-qualifying revenue ≤ min(x % of revenue, fixed amount)); small-business relief; group relief.
- **Minimum / top-up tax** for large groups (flag, computed externally or by rule).
- **Adjustments**: non-deductible expenses, exempt income, tax depreciation vs book depreciation, loss carry-forward with cap %, interest limitation (% of adjusted EBITDA).
- **Instalments/advance tax** schedule; return due *N* months after year end.
- **Deferred tax** (see [ACCOUNTING.md](ACCOUNTING.md)).

### A7. Service tax
- Single-stage tax on services; taxable value after **abatement %** by service category; full or **partial reverse charge** split between provider and recipient; cess on tax; point of taxation (invoice, payment or earlier of). Preset details in §9.

### Payroll taxes and contributions (handled by payroll-core)
Defined in [PAYROLL.md](PAYROLL.md) (progressive withholding, capped social contributions, banded employer pension, regional slab taxes, end-of-service benefits).

## 3. Determination pipeline

```text
input: document(type, date, supplier entity + registrations, customer + registrations/exemptions,
       ship-from, ship-to, bill-to, lines(product tax code, qty, price, discount), currency, priceIncludesTax)
1. resolve applicable tax types for supplier entity at document date (registrations + nexus state)
2. per tax type:
   A1: place of supply → intra/inter sub-jurisdiction → components; customer registration → reverse charge?
   A2: sourcing rule → jurisdiction stack; exemption certificate valid? product taxability per layer
   A3/A4: only on payment/receipt documents; section by payee type and nature
3. rate class per line from product tax code × jurisdiction (dated)
4. output: TaxDecision[] with explanation trail (rule ids applied) for audit and UI "why this tax?"
```

## 4. Calculation pipeline

```text
1. line base = net of line discounts (document discounts allocated by weight first, M7)
2. if priceIncludesTax: extract (MONEY M8 pattern)
3. compute per component at rule-pack roundingLevel (line | component | document), mode from rule pack
4. split-component halves via derived remainder (M8)
5. additional levies
6. document rounding to increment → round-off line
7. produce tax_lines + totals; verify Σ tax_lines = document tax total
```

## 5. Electronic documents (`EDocumentPort`)

| Model | Behaviour | Driver family |
|---|---|---|
| **Clearance (central registration)** | Invoice JSON/XML sent to a government registration portal before/at issue; returns a registration number, acknowledgement, signed QR; cancellation window; turnover-based applicability; maximum reporting delay after document date (e.g. 30 days) for larger taxpayers | `clearance-*` |
| **Network exchange (4/5-corner)** | Structured UBL-based XML exchanged between supplier and buyer service providers over a network; data reported in parallel to the authority; accredited provider required; phased mandates by revenue band; mandatory data elements list; archiving period | `network-*` |
| **Real-time reporting / post-audit** | Invoice issued normally; data reported within N hours/days or retained for audit | `reporting-*`, `archive-only` |

Common requirements: document schema version, mandatory field validation before send, idempotent submission, status machine (`draft → validated → submitted → accepted | rejected → cancelled`), retry with backoff, inbound documents for purchases, archive retention (rule), QR/stamp rendering on PDFs, fake driver for tests.

## 6. Schema (tenant templates, prefix `tx_` — shared by billing and accounting)

```text
tx_jurisdictions(code PK, parent_code, level, name, timezone, currency, locale)      -- seeded from rule pack
tx_registrations(id, entity_id, tax_type, jurisdiction_code, registration_no_enc, identifier_type, scheme, effective_from, effective_to)
tx_product_codes(code, kind enum(goods|service|digital), description)
tx_custom_taxes(id, code, name, kind, base jsonb, rate jsonb, applicability jsonb, compounding_order int, included_in_base_of text[], recoverable_pct_bp int, ledgers jsonb, rounding jsonb, return_boxes jsonb, active_from date, active_to date NULL)
tx_customer_tax_profiles(party_id, registrations jsonb, exemptions jsonb[{jurisdiction, certificate_no, reason, valid_to, file_id}], is_consumer bool)
tx_lines(id, doc_type, doc_id, doc_line_id, tax_type, component, jurisdiction_code, rate_class, rate_bp, base bigint, amount bigint, currency,
         recoverable enum(full|partial|none|blocked), reverse_charge bool, rule_set_version, explanation jsonb)
tx_nexus_tracking(jurisdiction_code, period_label, revenue bigint, txn_count int, threshold_met_at date NULL)
tx_returns(id, entity_id, return_def_code, period_label, status enum(draft|computed|reviewed|filed|amended), boxes jsonb, filed_ref, filed_at)
tx_edocuments(id, doc_type, doc_id, model, driver, status, external_ref, ack jsonb, qr text, submitted_at, error, attempts)
tx_withholding(id, doc_id, section_code, payee_party_id, base, rate_bp, amount, deposit_id NULL)
```

## 7. Rule pack schemas (validated by Zod in `tax-engine`)

```yaml
kind: tax-type
code: VAT1
archetype: multi-stage-credit
components: [{ code: A, share: "1/2" }, { code: B, share: "1/2" }, { code: I, share: "1" }]
splitRule: { intra: [A, B], inter: [I] }
rateClasses:
  - { class: standard, rateBp: 1800, effectiveFrom: 2025-09-22 }
  - { class: reduced-1, rateBp: 500, effectiveFrom: 2025-09-22 }
  - { class: special-1, rateBp: 4000, effectiveFrom: 2025-09-22 }
  - { class: zero, rateBp: 0 }
  - { class: exempt, rateBp: 0, creditAllowed: false }
rounding: { level: line, mode: HALF_UP, documentIncrement: 100 }
reverseCharge: { categories: [IMPORT_SERVICE, NOTIFIED_DOMESTIC] }
creditUtilisation: { I: [I, A, B], A: [A, I], B: [B, I] }
returns: [{ code: R-MONTHLY, frequency: monthly, dueDaysAfterPeriod: 20 }]
edocument: { model: clearance, applicability: { aatoThreshold: 50000000000 }, maxReportingDelayDays: 30 }
```

## 8. Acceptance tests (engine-level)

- Golden fixtures per rule pack (≥ 40 cases): intra/inter, inclusive/exclusive, reverse charge, zero vs exempt credit behaviour, mixed-rate document, discounts, round-off, credit note reversal, stacked jurisdictions with one exempt layer, nexus threshold crossing mid-period, withholding threshold crossing, missing payee ID higher rate.
- Property tests: Σ components = tax total; inclusive extraction `net + tax = gross`; determination is deterministic for identical input and date.
- Explanation trail present for every tax line.

## 9. Pre-integrated tax presets and the custom tax builder

Presets are shipped rule packs under `rules/presets/*`, each built on the archetypes above. A legal entity enables one or more presets with an effective date; presets are **immutable** and are customised by *clone → edit*. Every preset ships golden fixtures.

| Preset | Archetype | Default | What is pre-configured |
|---|---|---|---|
| **GST** (`rules/presets/gst`) | A1 split-component | **Enabled by default** for new companies | Components **CGST + SGST** (or **UTGST** for union-territory-type sub-jurisdictions) for intra-region supplies, **IGST** for inter-region and imports; compensation **cess** as an additional levy; rate classes 0 / 5 / 18 / 40 % plus nil, exempt and non-GST; HSN (goods) and SAC (services) codes; place-of-supply rules; reverse charge (RCM) incl. imports of services; ITC eligibility, blocked credits, apportionment; utilisation matrix (IGST → IGST, CGST, SGST; CGST → CGST, IGST; SGST → SGST, IGST); composition scheme flag; tax invoice / bill of supply / credit & debit note document rules; e-invoice (clearance model: IRN, signed QR, 30-day reporting limit above a turnover band) and e-way bill (movement document above a value threshold); return definitions for outward supplies, summary return with tax payment, and inward auto-statement reconciliation; late-fee and interest rules |
| **VAT** (`vat-standard`) | A1 single-component | off | Standard / reduced / zero / exempt / out-of-scope; reverse charge on imported services; region-wise breakdown of standard-rated supplies on the return; registration thresholds; return due N days after quarter; network-exchange e-invoicing option |
| **Excise duty** (`excise`) | A5 | off | Specific (per unit), ad valorem, mixed (higher-of or sum); bonded vs duty-paid stock; duty in downstream VAT/GST base (flag); removal documents |
| **Service tax** (`service-tax`) | Single-stage service tax (A1 without input chain or A2 variant) | off | Rate on taxable value after **abatement %** per service category; full and **partial reverse charge** split between provider and recipient; education/other cess on tax; point of taxation (invoice / payment / earlier of) |
| **Customs duty** (`customs-duty`) | Import duty stack (A5 family) | off | Assessable value = CIF + landing charges; basic duty; additional / countervailing duty; social-welfare surcharge on duty; safeguard and anti-dumping duty; import VAT/GST on (assessable value + duties); duty drawback; landed-cost capitalisation |
| **Sales tax** (`sales-tax-stacked`) | A2 | off | Stacked jurisdiction layers, economic-nexus thresholds, exemption certificates, use tax, marketplace rules |
| **Withholding** (`withholding`) | A3 / A4 | off | Section catalogue, single and aggregate thresholds, higher rate without payee ID, deposits, certificates, information returns |

### 9.1 Custom tax builder (user-defined taxes)

A tenant can define any tax or levy without code. Definition fields:

| Field | Options |
|---|---|
| Name, code, report label | free text, unique code |
| Kind | `tax`, `duty`, `levy`, `cess`, `surcharge`, `fee`, `withholding` |
| Base | line net · line net + selected taxes (compounding) · quantity · weight/volume · another tax amount (tax-on-tax) |
| Rate | percent (bp) · amount per unit · slab table on base · higher-of / sum of two rates |
| Applicability | product tax codes, categories, party types, registration status, regions, document types, date range, min/max base |
| Compounding order | integer position in the tax graph; `includedInBaseOf: [taxCodes]` |
| Recoverability | recoverable / non-recoverable / partial % (cost-capitalised when non-recoverable) |
| Posting | output ledger, input ledger, expense ledger for non-recoverable part |
| Rounding | mode, level, increment (MONEY.md M5/M6) |
| Inclusive pricing | allowed / not allowed |
| Returns | box mapping in any return definition; own register report |
| Withholding behaviour | deduct-at-payment toggle with thresholds (turns it into A3) |

Validation: the tax graph must be acyclic (`includedInBaseOf` edges); preview calculator must match engine output; a custom tax used on documents cannot be deleted (deactivate with end date).

### 9.2 Calculation order with multiple taxes

```text
1. line net (after discounts, MONEY M7 allocation)
2. duties/levies with lowest compounding order (e.g. customs, excise)
3. taxes whose base includes step-2 amounts (e.g. VAT/GST on value + duty)
4. cess/surcharge on tax amounts
5. withholding is computed on payment documents, never on the invoice
each step: Rational math, round once at its declared level; Σ of all tax lines verified against the document total
```

## Country and jurisdiction lists

- `ac_tax_settings.country` (migration 0018) names the country whose list of sub-jurisdictions applies. Null means free-text codes, as before.
- The lists are rule data in `rules/presets/jurisdictions.ts`, one file per country, each `verified: false` until an adviser signs it off. A region has a code (kept on settings and tax profiles, and the first characters of a tax id), a name, an abbreviation and aliases (West Bengal: `19`, `WB`, Paschimbanga, PBG).
- `GET accounting/tax/countries` and `GET accounting/tax/jurisdictions?country=IN` feed the pickers (permission `accounting:tax-settings:read`, so members can use them).
- With a country chosen, `PUT tax/settings`, `PUT parties/:id/tax-profile` and an expense's `counterpartyJurisdiction` refuse a code that is not on the list (400). Existing codes are not rewritten; choosing a country while a saved code is not on its list is refused until the code is fixed.

