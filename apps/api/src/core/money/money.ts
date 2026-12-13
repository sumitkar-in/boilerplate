import { CurrencyCode, exponentOf } from './currencies';
import {
  AmountOutOfRangeError,
  CurrencyMismatchError,
  InvalidMoneyError,
} from './errors';
import { Rational } from './rational';

export const MAX_DB_MINOR = 9_000_000_000_000_000_000n;

export type RoundingMode =
  'HALF_UP' | 'HALF_EVEN' | 'HALF_DOWN' | 'UP' | 'DOWN' | 'CEILING' | 'FLOOR';

export interface Money {
  readonly minor: bigint;
  readonly currency: CurrencyCode;
}

/** An unrounded amount. The only way back to Money is round(). */
export interface MoneyRational {
  readonly value: Rational;
  readonly currency: CurrencyCode;
}

export interface FxRate {
  readonly from: CurrencyCode;
  readonly to: CurrencyCode;
  /** Major-unit rate: 1 `from` = rate `to`. */
  readonly rate: Rational;
}

const checkRange = (minor: bigint): bigint => {
  if (minor > MAX_DB_MINOR || minor < -MAX_DB_MINOR) {
    throw new AmountOutOfRangeError(`Amount out of range: ${minor}`);
  }
  return minor;
};

export function money(minor: bigint | string, currency: CurrencyCode): Money {
  let value: bigint;
  if (typeof minor === 'string') {
    if (!/^-?\d+$/.test(minor))
      throw new InvalidMoneyError(`Invalid minor-unit string: ${minor}`);
    value = BigInt(minor);
  } else {
    value = minor;
  }
  return { minor: checkRange(value), currency };
}

const same = (a: Money, b: Money): void => {
  if (a.currency !== b.currency) {
    throw new CurrencyMismatchError(`${a.currency} vs ${b.currency}`);
  }
};

export const add = (a: Money, b: Money): Money => (
  same(a, b),
  money(a.minor + b.minor, a.currency)
);
export const sub = (a: Money, b: Money): Money => (
  same(a, b),
  money(a.minor - b.minor, a.currency)
);
export const neg = (a: Money): Money => money(-a.minor, a.currency);
export const abs = (a: Money): Money => (a.minor < 0n ? neg(a) : a);
export const isZero = (a: Money): boolean => a.minor === 0n;
export const isNegative = (a: Money): boolean => a.minor < 0n;

export function compare(a: Money, b: Money): -1 | 0 | 1 {
  same(a, b);
  return a.minor === b.minor ? 0 : a.minor < b.minor ? -1 : 1;
}

export function sum(list: Money[], currency?: CurrencyCode): Money {
  if (list.length === 0) {
    if (!currency)
      throw new InvalidMoneyError('sum() of an empty list needs a currency');
    return money(0n, currency);
  }
  return list.reduce(add);
}

export function mul(a: Money, r: Rational | bigint): MoneyRational {
  return { value: new Rational(a.minor).mul(r), currency: a.currency };
}

export function div(a: Money, d: Rational | bigint): MoneyRational {
  return { value: new Rational(a.minor).div(d), currency: a.currency };
}

function roundRational(x: Rational, mode: RoundingMode): bigint {
  const negative = x.num < 0n;
  const n = negative ? -x.num : x.num;
  const q = n / x.den;
  const rem = n % x.den;
  const twice = rem * 2n;
  const away = rem > 0n ? q + 1n : q;
  let mag: bigint;
  switch (mode) {
    case 'DOWN':
      mag = q;
      break;
    case 'UP':
      mag = away;
      break;
    case 'CEILING':
      mag = negative ? q : away;
      break;
    case 'FLOOR':
      mag = negative ? away : q;
      break;
    case 'HALF_UP':
      mag = twice >= x.den ? q + 1n : q;
      break;
    case 'HALF_DOWN':
      mag = twice > x.den ? q + 1n : q;
      break;
    case 'HALF_EVEN':
      mag = twice > x.den || (twice === x.den && q % 2n === 1n) ? q + 1n : q;
      break;
    default:
      throw new InvalidMoneyError(`Unknown rounding mode: ${String(mode)}`);
  }
  return negative ? -mag : mag;
}

/** Round to a whole minor unit, or to a multiple of `increment` minor units. No default mode (M5). */
export function round(
  x: MoneyRational,
  mode: RoundingMode,
  increment: bigint = 1n,
): Money {
  if (increment <= 0n)
    throw new InvalidMoneyError('Rounding increment must be positive');
  const steps = roundRational(x.value.div(increment), mode);
  return money(steps * increment, x.currency);
}

/** Largest-remainder allocation; parts always sum to total. Ties go to the larger weight, then the lower index. */
export function allocate(total: Money, weights: bigint[]): Money[] {
  if (weights.length === 0 || weights.some((w) => w < 0n)) {
    throw new InvalidMoneyError('Weights must be non-empty and non-negative');
  }
  const totalWeight = weights.reduce((s, w) => s + w, 0n);
  if (totalWeight === 0n) throw new InvalidMoneyError('Weights sum to zero');
  const negative = total.minor < 0n;
  const amount = negative ? -total.minor : total.minor;
  const shares = weights.map((w) => (amount * w) / totalWeight);
  const remainders = weights.map((w) => (amount * w) % totalWeight);
  let left = amount - shares.reduce((s, v) => s + v, 0n);
  const order = weights
    .map((w, i) => ({ i, w, r: remainders[i] }))
    .sort((a, b) =>
      a.r !== b.r
        ? a.r > b.r
          ? -1
          : 1
        : a.w !== b.w
          ? a.w > b.w
            ? -1
            : 1
          : a.i - b.i,
    );
  for (const { i } of order) {
    if (left === 0n) break;
    shares[i] += 1n;
    left -= 1n;
  }
  return shares.map((s) => money(negative ? -s : s, total.currency));
}

export function splitEven(total: Money, parts: number): Money[] {
  if (!Number.isInteger(parts) || parts < 1)
    throw new InvalidMoneyError('parts must be a positive integer');
  return allocate(
    total,
    Array.from({ length: parts }, () => 1n),
  );
}

export function prorate(
  amount: Money,
  numerator: bigint,
  denominator: bigint,
  mode: RoundingMode,
): Money {
  return round(mul(amount, new Rational(numerator, denominator)), mode);
}

export function convert(m: Money, fx: FxRate, mode: RoundingMode): Money {
  if (m.currency !== fx.from)
    throw new CurrencyMismatchError(`${m.currency} vs rate from ${fx.from}`);
  const shift = exponentOf(fx.to) - exponentOf(fx.from);
  const scale =
    shift >= 0
      ? new Rational(10n ** BigInt(shift))
      : new Rational(1n, 10n ** BigInt(-shift));
  return round(
    { value: new Rational(m.minor).mul(fx.rate).mul(scale), currency: fx.to },
    mode,
  );
}

export function toMajorString(m: Money): string {
  const exp = exponentOf(m.currency);
  const sign = m.minor < 0n ? '-' : '';
  const digits = (m.minor < 0n ? -m.minor : m.minor)
    .toString()
    .padStart(exp + 1, '0');
  if (exp === 0) return sign + digits;
  return `${sign}${digits.slice(0, -exp)}.${digits.slice(-exp)}`;
}

/** Display only; never parse the result back for storage (M13). */
export function format(m: Money, locale: string): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: m.currency,
  }).format(toMajorString(m) as unknown as number);
}

export function parse(
  text: string,
  locale: string,
  currency: CurrencyCode,
  mode?: RoundingMode,
): Money {
  const parts = new Intl.NumberFormat(locale).formatToParts(1234567.5);
  const group = parts.find((p) => p.type === 'group')?.value ?? ',';
  const decimal = parts.find((p) => p.type === 'decimal')?.value ?? '.';
  const cleaned = text
    .trim()
    .split(group)
    .join('')
    .split(decimal)
    .join('.')
    .replace(/[^\d.-]/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(cleaned))
    throw new InvalidMoneyError(`Cannot parse amount: ${text}`);
  const exp = exponentOf(currency);
  const frac = cleaned.split('.')[1] ?? '';
  const exact = Rational.fromDecimal(cleaned).mul(10n ** BigInt(exp));
  if (frac.length > exp && !mode) {
    throw new InvalidMoneyError(`Too many fractional digits for ${currency}`);
  }
  return round({ value: exact, currency }, mode ?? 'DOWN');
}
