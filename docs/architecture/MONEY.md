# Money Handling Specification (`apps/api/src/core/money`)

> Aligned note: `core/money` does not exist yet in the boilerplate; build it first (it blocks Accounting and Payroll). Columns are `bigint` minor units + `char(3)` currency; DTO validation uses class-validator.

Every amount in the system (prices, invoices, vouchers, tax, payroll, usage, FX) goes through `apps/api/src/core/money`. This spec is the contract; the `handle-money` skill (`skills/handle-money/`) is how to apply it. A PR that touches money and violates any **MUST** below is rejected by CI or review.

## 1. Invariants (MUST)

| # | Rule | Enforcement |
|---|---|---|
| M1 | Amounts are **integers in minor units** (`bigint` in TS, `BIGINT` in SQL). Never `number`, never `float`, `double`, `real`, `money` or `NUMERIC` for stored amounts. | ESLint rule `no-money-number` (identifiers matching `/amount|price|total|tax|fee|balance|gross|net|salary|wage|cost/i` typed `number` fail); `lint:sql` blocks `REAL`, `DOUBLE PRECISION`, `MONEY` columns; conformance test checks every money column is `bigint` with a sibling `currency` |
| M2 | Every amount carries its **currency** (`Money { minor: bigint; currency: CurrencyCode }`). Arithmetic across currencies throws `CurrencyMismatchError`. | Type system + runtime check |
| M3 | Currency **exponent** (0, 2, 3, or other) comes from ISO 4217 metadata in `apps/api/src/core/money/currencies.ts`; never assume 2. | Unit tests over all currencies |
| M4 | **No implicit rounding.** Any operation that can produce a fraction (multiply by a rate, divide, prorate, convert) returns a `Fraction`/`Rational` until an explicit `round(mode)` call. | API shape: `mul`, `div`, `ratio` return `Rational`; only `round()` returns `Money` |
| M5 | **Rounding mode is explicit** and comes from the caller's rule set: `HALF_UP`, `HALF_EVEN`, `HALF_DOWN`, `UP` (away from zero), `DOWN` (toward zero), `CEILING`, `FLOOR`, plus **round to increment** (e.g. nearest 5 or 100 minor units). | No default parameter on `round()` |
| M6 | **Round once, at the declared level** (`line`, `component`, `document`). Never round partial sums and then round again. | Rule set declares `roundingLevel`; golden tests |
| M7 | **Splits always sum exactly.** Any allocation (tax split into components, cost allocation, instalments, proration across lines, discount spread) uses `allocate(total, weights)` with the largest-remainder method; residual goes to a deterministic line (largest weight, ties by lowest index). | Property test: `Σ parts == total` for random inputs |
| M8 | **Derived halves**: when a total is split into two components (e.g. two equal tax parts), compute one part, then `other = total − part`. Never round both independently. **Exception (ADR 0144):** where the law charges two equal parts (central and state GST), each is rounded from its own rate so both are the same, and the line tax is their sum. | Property test |
| M9 | **Exact rational arithmetic** for intermediate steps: rates as basis points or `Rational(num, den)` from decimal strings; never parse rates through `parseFloat`. | `Rate.fromString('0.0825')` exact; `Rate.fromBp(825)` |
| M10 | **Overflow safety**: `bigint` has no overflow, but DB `BIGINT` is 64-bit. Any result with `abs(minor) > 9_000_000_000_000_000_000` (`MAX_DB_MINOR`, safely below 2⁶³−1) throws `AmountOutOfRangeError` before persistence; the DB CHECK in §4 repeats the bound. | Unit test at boundaries |
| M11 | **Serialisation**: amounts cross the API as **strings** of minor units (`"12345"`) plus `currency`, and optionally a formatted display string. JSON numbers are forbidden for money. | class-validator money DTO (`@IsMoneyMinor()`); OpenAPI type `string` with pattern `^-?\d+$` |
| M12 | **Parsing user input**: `Money.parse("1,234.50", locale, currency)` uses CLDR separators; rejects more fractional digits than the currency exponent unless an explicit rounding mode is passed. | Unit tests across locales (comma/period decimal, 3-3 and 2-3 grouping) |
| M13 | **Display** uses `Intl.NumberFormat` with currency and locale; display strings are never parsed back for storage. | UI lint |
| M14 | **Sign convention** is explicit per context: ledger lines store non-negative debit/credit; signed balances (Dr +, Cr −) only in computed views; refunds/credit notes are separate documents, not negative invoices. | Schema CHECKs |
| M15 | **FX**: rates stored as `NUMERIC(18,8)` or `Rational`, with `(from, to, date, rateType, source)`. Conversion = `round(mode)(amount × rate)`; realised and unrealised differences posted to dedicated ledgers. Inverse rate is a separate stored rate, not `1/rate` at runtime unless declared. | Golden tests |
| M16 | **Idempotency**: every money-moving write (charge, refund, posting, payout, payroll disbursement) carries an idempotency key with a UNIQUE constraint. | Conformance test |
| M17 | **Immutability**: issued invoices, posted vouchers, locked payroll runs and payslips are never updated; corrections are new documents (credit note, reversal, supplementary run). | DB triggers block UPDATE on locked rows |
| M18 | **Reconciliation**: every money store has a verifier (TB = 0, invoice totals = Σ lines, payslip net = earnings − deductions, gateway vs local). Mismatch raises an alert and blocks close/lock. | Nightly jobs |
| M19 | **Percent display ≠ calculation**: UI may show `8.25%`, engine uses `825 bp` or `Rational(33, 400)`. | — |
| M20 | **Tests**: every money function has (a) unit tests for each rounding mode at `.5` boundaries, negative values, zero, max; (b) property tests for M7/M8; (c) golden fixtures for regime-specific calculations. | Coverage gate 100% lines on `apps/api/src/core/money` |

## 2. API (`apps/api/src/core/money`)

```ts
type CurrencyCode = string & { __brand: 'CurrencyCode' };      // validated ISO 4217
interface Money { readonly minor: bigint; readonly currency: CurrencyCode }
class Rational { constructor(num: bigint, den: bigint) }          // normalised, den > 0
type RoundingMode = 'HALF_UP'|'HALF_EVEN'|'HALF_DOWN'|'UP'|'DOWN'|'CEILING'|'FLOOR';

money(minor: bigint|string, currency): Money
add(a, b): Money;  sub(a, b): Money;  neg(a): Money;  abs(a): Money
mul(a: Money, r: Rational|Rate|bigint): MoneyRational        // unrounded
div(a: Money, d: bigint|Rational): MoneyRational             // unrounded
round(x: MoneyRational, mode: RoundingMode, increment?: bigint): Money
allocate(total: Money, weights: bigint[]): Money[]           // largest remainder, exact
splitEven(total: Money, parts: number): Money[]
prorate(amount: Money, numerator: bigint, denominator: bigint, mode): Money   // e.g. ms remaining / ms period
sum(list: Money[]): Money
compare(a, b): -1|0|1;  isZero; isNegative
toMajorString(m): string;  format(m, locale, opts): string;  parse(s, locale, currency, mode?): Money
convert(m: Money, rate: FxRate, mode): Money
Rate.fromBp(bp: number|bigint); Rate.fromString('18.5%'|'0.185')
```

## 3. Standard calculations (how to write them)

**Line amount** — `round(mode)(qty × unitPrice)` with qty as `Rational` from `NUMERIC(18,4)`.

**Discount then tax (exclusive)**
```text
net_line   = round(lineMode)(qty × unit) − line_discount
tax_comp_i = depends on roundingLevel:
   line:      round(taxMode)(net_line × rate_i)
   document:  round(taxMode)(Σ net_lines_for_rate × rate_i), then allocate back to lines by net weight (M7)
```

**Tax-inclusive extraction** — `net = round(mode)(gross × 10000 / (10000 + rate_bp))`; `tax = gross − net` (M8). Never compute both by rounding.

**Split components** (e.g. a tax split equally into two authorities): `a = round(mode)(tax_total / 2)`, `b = tax_total − a`.

**Proration (ms)** — `prorate(amount, remainingMs, periodMs, mode)`; credit and charge computed separately then netted; net may be negative → credit balance.

**Graduated tiers** — compute each tier in `Rational`, sum, round once (M6).

**Instalments / EMIs** — schedule from exact formula, round each instalment, final instalment = outstanding (so balance hits exactly zero).

**Payroll proration** — `round(componentRule)(monthly × paidDays / periodDays)`; per-component rounding as rule-set parameter.

**Cash rounding** — document total rounded to increment (e.g. nearest whole unit) with the difference posted to a Round-off ledger line; recorded, never hidden.

## 4. Database

```sql
amount        BIGINT NOT NULL,
currency      CHAR(3) NOT NULL,
CHECK (amount BETWEEN -9000000000000000000 AND 9000000000000000000)
```
Totals on headers are **denormalised and verified**: a deferred constraint trigger (allow-listed raw) or nightly verifier checks header = Σ lines.

## 5. Review checklist (copy into PR template)

- [ ] No `number` used for any amount; no `parseFloat`/`toFixed`/`Math.round` on money.
- [ ] Every `round()` names its mode and the rule-set source of that mode.
- [ ] Rounding happens once at the declared level.
- [ ] Every split uses `allocate()` or the derived-remainder pattern; property test added.
- [ ] Currency checked on every binary operation; FX conversions name the rate type and date.
- [ ] API returns amounts as strings; DB columns `BIGINT` + `currency`.
- [ ] Idempotency key on the money-moving write; corrections are new documents.
- [ ] Golden fixture covers the new calculation, including `.5` boundaries and negatives.
