# Money patterns (apps/api/src/core/money)

```ts
import { money, mul, div, round, allocate, prorate, sum, sub, Rational, Rate, convert } from '@platform/lib-money';

// 1. Line total: qty NUMERIC(18,4) as string → exact Rational
const line = round(mul(unitPrice, Rational.fromDecimal(qtyStr)), rules.lineRounding);

// 2. Exclusive tax at line level
const tax = round(mul(lineNet, Rate.fromBp(rateBp)), rules.taxRounding);

// 3. Tax at document level, allocated back to lines
const docTax = round(mul(sum(netsForRate), Rate.fromBp(rateBp)), rules.taxRounding);
const perLine = allocate(docTax, netsForRate.map(n => n.minor));

// 4. Inclusive extraction (derived remainder)
const net = round(div(mul(gross, 10_000n), 10_000n + BigInt(rateBp)), rules.taxRounding);
const inclTax = sub(gross, net);

// 5. Split into two components
const partA = round(div(taxTotal, 2n), rules.componentRounding);
const partB = sub(taxTotal, partA);

// 6. Document discount spread before tax
const discounts = allocate(docDiscount, lines.map(l => l.net.minor));

// 7. Proration in ms
const credit = prorate(oldAmount, BigInt(periodEnd - changeAt), BigInt(periodEnd - periodStart), 'HALF_UP');
const charge = prorate(newAmount, BigInt(periodEnd - changeAt), BigInt(periodEnd - periodStart), 'HALF_UP');
const netDue = sub(charge, credit);           // may be negative → credit balance

// 8. Graduated tiers: accumulate Rational, round once
let acc = Rational.zero(); let prev = 0n;
for (const t of tiers) { const units = min(qty, t.upTo ?? qty) - prev; if (units <= 0n) break; acc = acc.add(Rational.of(units * t.unitMinor)); prev = t.upTo ?? qty; }
const tiered = round(money.fromRational(acc, cur), 'HALF_UP');

// 9. FX conversion with stored rate
const base = convert(txnAmount, { from: 'EUR', to: baseCur, rate: '1.08350000', date, type: 'standard' }, 'HALF_UP');

// 10. Instalments that close exactly
const schedule = buildEmi(principal, annualRateBp, months, 'HALF_UP'); // last row: principal = outstanding

// 11. Payroll proration per component rule
const pay = round(div(mul(monthly, paidDaysRational), periodDays), component.rounding);

// 12. Cash rounding to increment with visible round-off line
const rounded = round(total, 'HALF_UP', 100n);       // nearest 100 minor units
const roundOff = sub(rounded, total);                // post to Round-off ledger
```
