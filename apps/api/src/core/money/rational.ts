import { InvalidMoneyError } from './errors';

const gcd = (a: bigint, b: bigint): bigint => {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) [x, y] = [y, x % y];
  return x;
};

/** Exact fraction, always normalised with den > 0. */
export class Rational {
  readonly num: bigint;
  readonly den: bigint;

  constructor(num: bigint, den: bigint = 1n) {
    if (den === 0n) throw new InvalidMoneyError('Rational denominator is zero');
    const sign = den < 0n ? -1n : 1n;
    const g = gcd(num, den);
    this.num = (sign * num) / g;
    this.den = (sign * den) / g;
  }

  /** Exact parse of a plain decimal string such as "0.0825" or "-12". Never goes through floats. */
  static fromDecimal(text: string): Rational {
    const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text.trim());
    if (!m) throw new InvalidMoneyError(`Invalid decimal: ${text}`);
    const frac = m[3] ?? '';
    const num = BigInt(m[2] + frac) * (m[1] ? -1n : 1n);
    return new Rational(num, 10n ** BigInt(frac.length));
  }

  add(o: Rational): Rational {
    return new Rational(this.num * o.den + o.num * this.den, this.den * o.den);
  }
  mul(o: Rational | bigint): Rational {
    const r = typeof o === 'bigint' ? new Rational(o) : o;
    return new Rational(this.num * r.num, this.den * r.den);
  }
  div(o: Rational | bigint): Rational {
    const r = typeof o === 'bigint' ? new Rational(o) : o;
    return new Rational(this.num * r.den, this.den * r.num);
  }
  isZero(): boolean {
    return this.num === 0n;
  }
}

/** Percentage / rate helpers; display percent never feeds calculation directly (M19). */
export const Rate = {
  fromBp(bp: number | bigint): Rational {
    if (typeof bp === 'number' && !Number.isInteger(bp)) {
      throw new InvalidMoneyError('Basis points must be an integer');
    }
    return new Rational(BigInt(bp), 10000n);
  },
  /** "18.5%" -> 37/200 ; "0.185" -> 37/200 */
  fromString(text: string): Rational {
    const t = text.trim();
    if (t.endsWith('%')) return Rational.fromDecimal(t.slice(0, -1)).div(100n);
    return Rational.fromDecimal(t);
  },
};
