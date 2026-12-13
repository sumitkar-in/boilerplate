import {
  AmountOutOfRangeError,
  CurrencyMismatchError,
  InvalidMoneyError,
  MAX_DB_MINOR,
  Rate,
  Rational,
  RoundingMode,
  abs,
  add,
  allocate,
  compare,
  convert,
  currency,
  div,
  exponentOf,
  format,
  isNegative,
  isZero,
  money,
  mul,
  neg,
  parse,
  prorate,
  round,
  splitEven,
  sub,
  sum,
  toMajorString,
} from './index';

const INR = currency('INR');
const USD = currency('USD');
const JPY = currency('JPY');
const KWD = currency('KWD');
const r = (n: bigint, d: bigint) => new Rational(n, d);
const rnd = (n: bigint, d: bigint, mode: RoundingMode, inc?: bigint) =>
  round({ value: r(n, d), currency: INR }, mode, inc).minor;

describe('currencies', () => {
  it('uses ISO exponents and rejects unknown codes', () => {
    expect([exponentOf(INR), exponentOf(JPY), exponentOf(KWD)]).toEqual([
      2, 0, 3,
    ]);
    expect(() => currency('XXX')).toThrow(InvalidMoneyError);
    expect(() => currency('toString')).toThrow(InvalidMoneyError);
  });
});

describe('Rational and Rate', () => {
  it('normalises and does exact arithmetic', () => {
    expect(r(2n, -4n)).toEqual(r(-1n, 2n));
    expect(r(1n, 3n).add(r(1n, 6n))).toEqual(r(1n, 2n));
    expect(r(1n, 2n).div(r(1n, 4n))).toEqual(r(2n));
    expect(r(0n, 5n).isZero()).toBe(true);
    expect(() => r(1n, 0n)).toThrow(InvalidMoneyError);
  });
  it('parses decimals and rates exactly', () => {
    expect(Rational.fromDecimal('0.0825')).toEqual(r(33n, 400n));
    expect(Rational.fromDecimal('-12')).toEqual(r(-12n));
    expect(Rate.fromString('18.5%')).toEqual(r(37n, 200n));
    expect(Rate.fromString('0.185')).toEqual(r(37n, 200n));
    expect(Rate.fromBp(825)).toEqual(r(33n, 400n));
    expect(() => Rate.fromBp(1.5)).toThrow(InvalidMoneyError);
    expect(() => Rational.fromDecimal('1e3')).toThrow(InvalidMoneyError);
  });
});

describe('round() at .5 boundaries', () => {
  // columns: 2.5, -2.5, 4.5, -4.5
  it.each([
    ['HALF_UP', 3n, -3n, 5n, -5n],
    ['HALF_DOWN', 2n, -2n, 4n, -4n],
    ['HALF_EVEN', 2n, -2n, 4n, -4n],
    ['UP', 3n, -3n, 5n, -5n],
    ['DOWN', 2n, -2n, 4n, -4n],
    ['CEILING', 3n, -2n, 5n, -4n],
    ['FLOOR', 2n, -3n, 4n, -5n],
  ] as const)('%s', (mode, p25, n25, p45, n45) => {
    expect(rnd(5n, 2n, mode)).toBe(p25);
    expect(rnd(-5n, 2n, mode)).toBe(n25);
    expect(rnd(9n, 2n, mode)).toBe(p45);
    expect(rnd(-9n, 2n, mode)).toBe(n45);
  });
  it.each([
    ['HALF_UP', 1n, 2n],
    ['HALF_DOWN', 1n, 2n],
    ['HALF_EVEN', 1n, 2n],
    ['UP', 2n, 2n],
    ['DOWN', 1n, 1n],
    ['CEILING', 2n, 2n],
    ['FLOOR', 1n, 1n],
  ] as const)('%s off the boundary (1.49, 1.51)', (mode, low, high) => {
    expect(rnd(149n, 100n, mode)).toBe(low);
    expect(rnd(151n, 100n, mode)).toBe(high);
  });
  it('handles zero, whole values and increments', () => {
    expect(rnd(0n, 7n, 'HALF_UP')).toBe(0n);
    expect(rnd(10n, 1n, 'UP')).toBe(10n);
    expect(rnd(1237n, 1n, 'HALF_UP', 5n)).toBe(1235n);
    expect(rnd(1238n, 1n, 'HALF_UP', 5n)).toBe(1240n);
    expect(rnd(250n, 1n, 'HALF_UP', 100n)).toBe(300n);
    expect(() => rnd(1n, 1n, 'UP', 0n)).toThrow(InvalidMoneyError);
    expect(() => rnd(1n, 2n, 'BOGUS' as RoundingMode)).toThrow(
      InvalidMoneyError,
    );
  });
});

describe('arithmetic', () => {
  const a = money(1000n, INR);
  const b = money(250n, INR);
  it('adds, subtracts, compares', () => {
    expect(add(a, b).minor).toBe(1250n);
    expect(sub(b, a).minor).toBe(-750n);
    expect(neg(b).minor).toBe(-250n);
    expect(abs(neg(b))).toEqual(b);
    expect(abs(b)).toBe(b);
    expect([compare(a, b), compare(b, a), compare(a, a)]).toEqual([1, -1, 0]);
    expect([isZero(money(0n, INR)), isNegative(neg(b)), isNegative(b)]).toEqual(
      [true, true, false],
    );
  });
  it('rejects currency mixing', () => {
    expect(() => add(a, money(1n, USD))).toThrow(CurrencyMismatchError);
    expect(() => compare(a, money(1n, USD))).toThrow(CurrencyMismatchError);
  });
  it('sum handles empty lists only with a currency', () => {
    expect(sum([a, b]).minor).toBe(1250n);
    expect(sum([], INR).minor).toBe(0n);
    expect(() => sum([])).toThrow(InvalidMoneyError);
  });
  it('mul/div stay exact until round()', () => {
    expect(round(mul(a, Rate.fromString('18%')), 'HALF_UP').minor).toBe(180n);
    expect(round(div(money(100n, INR), 3n), 'HALF_UP').minor).toBe(33n);
    expect(round(div(money(100n, INR), r(3n)), 'UP').minor).toBe(34n);
  });
  it('enforces the 64-bit bound and string input', () => {
    expect(money(MAX_DB_MINOR, INR).minor).toBe(MAX_DB_MINOR);
    expect(() => money(MAX_DB_MINOR + 1n, INR)).toThrow(AmountOutOfRangeError);
    expect(() => money(-MAX_DB_MINOR - 1n, INR)).toThrow(AmountOutOfRangeError);
    expect(money('-12345', INR).minor).toBe(-12345n);
    expect(() => money('12.5', INR)).toThrow(InvalidMoneyError);
  });
});

describe('allocate / splitEven', () => {
  it('splits exactly and deterministically', () => {
    expect(
      allocate(money(100n, INR), [1n, 1n, 1n]).map((m) => m.minor),
    ).toEqual([34n, 33n, 33n]);
    expect(
      allocate(money(-100n, INR), [1n, 1n, 1n]).map((m) => m.minor),
    ).toEqual([-34n, -33n, -33n]);
    expect(allocate(money(10n, INR), [0n, 3n, 1n]).map((m) => m.minor)).toEqual(
      [0n, 8n, 2n],
    );
    expect(allocate(money(5n, INR), [1n, 2n]).map((m) => m.minor)).toEqual([
      2n,
      3n,
    ]);
    expect(splitEven(money(101n, INR), 2).map((m) => m.minor)).toEqual([
      51n,
      50n,
    ]);
  });
  it('rejects bad weights', () => {
    expect(() => allocate(money(1n, INR), [])).toThrow(InvalidMoneyError);
    expect(() => allocate(money(1n, INR), [-1n, 2n])).toThrow(
      InvalidMoneyError,
    );
    expect(() => allocate(money(1n, INR), [0n, 0n])).toThrow(InvalidMoneyError);
    expect(() => splitEven(money(1n, INR), 0)).toThrow(InvalidMoneyError);
  });
  it('property: parts always sum to total (seeded)', () => {
    let seed = 123456789n;
    const next = (max: bigint) =>
      ((seed =
        (seed * 6364136223846793005n + 1442695040888963407n) % 2n ** 64n),
      seed >> 20n) % max;
    for (let i = 0; i < 500; i++) {
      const total = money(next(2_000_000n) - 1_000_000n, INR);
      const weights = Array.from({ length: Number(next(8n)) + 1 }, () =>
        next(1000n),
      );
      if (weights.every((w) => w === 0n)) weights[0] = 1n;
      const parts = allocate(total, weights);
      expect(sum(parts, INR).minor).toBe(total.minor);
      parts.forEach((p, idx) => {
        if (weights[idx] === 0n) expect(p.minor).toBe(0n);
      });
    }
  });
  it('derived-remainder pattern keeps halves exact (M8)', () => {
    const tax = money(101n, INR);
    const half = round(div(tax, 2n), 'HALF_UP');
    expect(add(half, sub(tax, half)).minor).toBe(101n);
  });
});

describe('prorate / convert', () => {
  it('prorates with explicit mode', () => {
    expect(prorate(money(3000000n, INR), 15n, 31n, 'HALF_UP').minor).toBe(
      1451613n,
    );
    expect(prorate(money(3000000n, INR), 15n, 31n, 'DOWN').minor).toBe(
      1451612n,
    );
  });
  it('converts across exponents', () => {
    const fx = { from: USD, to: JPY, rate: Rational.fromDecimal('150.5') };
    expect(convert(money(1000n, USD), fx, 'HALF_UP').minor).toBe(1505n);
    const back = { from: JPY, to: KWD, rate: Rational.fromDecimal('0.002') };
    expect(convert(money(1000n, JPY), back, 'HALF_UP').minor).toBe(2000n);
    expect(() => convert(money(1n, INR), fx, 'UP')).toThrow(
      CurrencyMismatchError,
    );
  });
});

describe('string, format, parse', () => {
  it('toMajorString respects exponent and sign', () => {
    expect(toMajorString(money(123456n, INR))).toBe('1234.56');
    expect(toMajorString(money(-5n, INR))).toBe('-0.05');
    expect(toMajorString(money(-5n, JPY))).toBe('-5');
    expect(toMajorString(money(1n, KWD))).toBe('0.001');
  });
  it('formats for display', () => {
    expect(format(money(123456n, USD), 'en-US')).toBe('$1,234.56');
    expect(format(money(-5n, USD), 'en-US')).toBe('-$0.05');
  });
  it('parses by locale', () => {
    expect(parse('1,234.50', 'en-US', USD).minor).toBe(123450n);
    expect(parse('1.234,50', 'de-DE', currency('EUR')).minor).toBe(123450n);
    expect(parse('-12', 'en-US', JPY).minor).toBe(-12n);
    expect(parse('$1,234.567', 'en-US', USD, 'HALF_UP').minor).toBe(123457n);
    expect(() => parse('1.234', 'en-US', USD)).toThrow(InvalidMoneyError);
    expect(() => parse('abc', 'en-US', USD)).toThrow(InvalidMoneyError);
  });
});
