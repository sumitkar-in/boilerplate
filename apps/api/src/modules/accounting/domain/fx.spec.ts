import { carriedValue, FxRuleError, RATE_PATTERN, revalue, toBase } from './fx';

describe('foreign amounts in base currency', () => {
  it('respects the minor units of both currencies', () => {
    expect(toBase(10000n, 'USD', 'INR', '83.25', 'HALF_EVEN')).toBe(832500n);
    expect(toBase(1000n, 'JPY', 'INR', '0.5531', 'HALF_EVEN')).toBe(55310n);
    expect(toBase(1234n, 'KWD', 'INR', '270', 'HALF_EVEN')).toBe(33318n);
  });

  it('takes only positive rates', () => {
    for (const ok of ['1', '83.25', '0.00000001'])
      expect(RATE_PATTERN.test(ok)).toBe(true);
    for (const bad of ['0', '0.00', '-1', '1e3', '', '1.123456789'])
      expect(RATE_PATTERN.test(bad)).toBe(false);
  });

  it('clears the whole base value by the time the foreign balance is nil', () => {
    const bill = { foreignTotal: 300n, baseTotal: 1000n };
    const first = carriedValue(
      { ...bill, paid: 100n, foreignLeft: 300n, baseLeft: 1000n },
      'INR',
      'HALF_EVEN',
    );
    const second = carriedValue(
      { ...bill, paid: 100n, foreignLeft: 200n, baseLeft: 1000n - first },
      'INR',
      'HALF_EVEN',
    );
    const last = carriedValue(
      {
        ...bill,
        paid: 100n,
        foreignLeft: 100n,
        baseLeft: 1000n - first - second,
      },
      'INR',
      'HALF_EVEN',
    );
    expect([first, second, last]).toEqual([333n, 333n, 334n]);
  });

  it('refuses to pay more than is owed', () => {
    expect(() =>
      carriedValue(
        {
          paid: 2n,
          foreignLeft: 1n,
          foreignTotal: 1n,
          baseTotal: 1n,
          baseLeft: 1n,
        },
        'INR',
        'HALF_EVEN',
      ),
    ).toThrow();
  });
});

describe('revaluation of open bills', () => {
  const bill = (
    direction: 'receivable' | 'payable',
    foreignMinor: bigint,
    carriedMinor: bigint,
    code = 'USD',
  ) => ({ direction, foreignMinor, carriedMinor, currency: code });

  it('gains on what is owed to us and loses on what we owe when a currency rises', () => {
    const rows = revalue(
      [
        bill('receivable', 10_000n, 800_000n),
        bill('receivable', 5_000n, 410_000n),
        bill('payable', 10_000n, 800_000n),
      ],
      new Map([['USD', '85']]),
      'INR',
      'HALF_UP',
    );
    expect(rows.map((r) => [r.direction, r.valueMinor, r.gainMinor])).toEqual([
      ['receivable', 1_275_000n, 65_000n],
      ['payable', 850_000n, -50_000n],
    ]);
  });
  it('needs a rate for every currency', () => {
    expect(() =>
      revalue(
        [bill('payable', 1n, 1n, 'EUR')],
        new Map([['USD', '85']]),
        'INR',
        'HALF_UP',
      ),
    ).toThrow(FxRuleError);
  });
});
