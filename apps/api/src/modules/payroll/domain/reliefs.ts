import {
  Rational,
  money,
  mul,
  round,
  type CurrencyCode,
  type RoundingMode,
} from '../../../core/money';
import type { TaxReliefRule } from '../rules/presets';

/** One month of the tax year, as far as rent relief goes. */
export interface RentMonth {
  allowanceMinor: bigint;
  wageMinor: bigint;
  rentMinor: bigint;
  city: string;
}

const least = (...values: bigint[]) => values.reduce((a, b) => (b < a ? b : a));

/** The exempt part of the rent allowance, month by month: the least of the three the law compares. */
export function rentRelief(
  months: RentMonth[],
  rule: TaxReliefRule['hra'],
  cur: CurrencyCode,
  mode: RoundingMode,
): bigint {
  const share = (amount: bigint, bp: number) =>
    round(mul(money(amount, cur), new Rational(BigInt(bp), 10_000n)), mode)
      .minor;
  return months.reduce((total, m) => {
    const over = m.rentMinor - share(m.wageMinor, rule.rentOverPayBp);
    if (over <= 0n || m.allowanceMinor <= 0n) return total;
    const named = m.city.trim().toUpperCase();
    const city = rule.cities.includes(rule.aliases?.[named] ?? named);
    return (
      total +
      least(
        m.allowanceMinor,
        over,
        share(m.wageMinor, city ? rule.cityBp : rule.otherBp),
      )
    );
  }, 0n);
}

/** What was allowed: the total, and each part by deduction code or `group:<name>`, for the returns. */
export interface Reliefs {
  totalMinor: bigint;
  parts: Record<string, bigint>;
}

/** Everything claimed for the year, each held to its own limit and then to its group's. */
export function deductions(
  rule: TaxReliefRule,
  claims: ReadonlyMap<string, bigint>,
  ownFundMinor: bigint,
): Reliefs {
  const groups = new Map<string, bigint>();
  const parts: Record<string, bigint> = {};
  let totalMinor = 0n;
  for (const item of rule.items) {
    let amount = claims.get(item.code) ?? 0n;
    if (item.limitMinor) amount = least(amount, BigInt(item.limitMinor));
    if (amount) parts[item.code] = amount;
    if (item.group)
      groups.set(item.group, (groups.get(item.group) ?? 0n) + amount);
    else totalMinor += amount;
  }
  if (rule.ownFundGroup) {
    if (ownFundMinor) parts.own_fund = ownFundMinor;
    groups.set(
      rule.ownFundGroup,
      (groups.get(rule.ownFundGroup) ?? 0n) + ownFundMinor,
    );
  }
  for (const [name, amount] of groups) {
    const limit = rule.groups[name]?.limitMinor;
    const allowed = limit ? least(amount, BigInt(limit)) : amount;
    if (allowed) parts[`group:${name}`] = allowed;
    totalMinor += allowed;
  }
  return { totalMinor, parts };
}
