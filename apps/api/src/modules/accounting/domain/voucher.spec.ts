import { MAX_DB_MINOR } from '../../../core/money';
import {
  MAX_LINES,
  VoucherRuleError,
  requestHash,
  reverseLines,
  validateVoucher,
  type DraftLine,
} from './voucher';

const L = (
  side: 'debit' | 'credit',
  minor: bigint,
  ledgerId = 'a',
): DraftLine => ({ ledgerId, side, minor });

describe('validateVoucher', () => {
  it('accepts a balanced two-line voucher and returns the total', () => {
    expect(
      validateVoucher([L('debit', 10_000n), L('credit', 10_000n, 'b')]).total,
    ).toBe(10_000n);
  });

  it('accepts many lines that balance in total', () => {
    expect(
      validateVoucher([L('debit', 3n), L('debit', 4n), L('credit', 7n, 'b')])
        .total,
    ).toBe(7n);
    expect(
      validateVoucher([
        L('debit', 100n),
        L('credit', 33n),
        L('credit', 33n),
        L('credit', 34n),
      ]).total,
    ).toBe(100n);
  });

  it('rejects too few and too many lines', () => {
    expect(() => validateVoucher([])).toThrow(VoucherRuleError);
    expect(() => validateVoucher([L('debit', 1n)])).toThrow(VoucherRuleError);
    const many = Array.from({ length: MAX_LINES + 1 }, (_, i) =>
      L(i % 2 ? 'credit' : 'debit', 1n),
    );
    expect(() => validateVoucher(many)).toThrow(/at most/);
    const ok = Array.from({ length: MAX_LINES }, (_, i) =>
      L(i % 2 ? 'credit' : 'debit', 1n),
    );
    expect(validateVoucher(ok).total).toBe(BigInt(MAX_LINES / 2));
  });

  it('rejects zero, negative and out-of-range amounts', () => {
    expect(() => validateVoucher([L('debit', 0n), L('credit', 0n)])).toThrow(
      /greater than zero/,
    );
    expect(() => validateVoucher([L('debit', -5n), L('credit', -5n)])).toThrow(
      /greater than zero/,
    );
    expect(() =>
      validateVoucher([
        L('debit', MAX_DB_MINOR + 1n),
        L('credit', MAX_DB_MINOR + 1n),
      ]),
    ).toThrow(/out of range/);
  });

  it('rejects an off-by-one imbalance and a one-sided voucher', () => {
    expect(() =>
      validateVoucher([L('debit', 1000n), L('credit', 999n)]),
    ).toThrow(/not balanced/);
    expect(() => validateVoucher([L('debit', 5n), L('debit', 5n)])).toThrow(
      /not balanced/,
    );
  });

  it('keeps exactness for amounts beyond 2^53', () => {
    const big = 9_007_199_254_740_993n; // not representable as a double
    expect(
      validateVoucher([
        L('debit', big),
        L('credit', big - 1n),
        L('credit', 1n, 'c'),
      ]).total,
    ).toBe(big);
  });

  it('allows a total at exactly the database maximum', () => {
    expect(
      validateVoucher([L('debit', MAX_DB_MINOR), L('credit', MAX_DB_MINOR)])
        .total,
    ).toBe(MAX_DB_MINOR);
  });
});

describe('reverseLines', () => {
  it('swaps every side and keeps amounts, ledgers and order', () => {
    const lines = [
      L('debit', 7n, 'a'),
      L('credit', 4n, 'b'),
      L('credit', 3n, 'c'),
    ];
    const reversed = reverseLines(lines);
    expect(reversed.map((l) => [l.ledgerId, l.side, l.minor])).toEqual([
      ['a', 'credit', 7n],
      ['b', 'debit', 4n],
      ['c', 'debit', 3n],
    ]);
    expect(validateVoucher(reversed).total).toBe(7n);
    expect(reverseLines(reversed)).toEqual(lines); // reversing twice restores it
  });
});

describe('requestHash', () => {
  it('keeps the digest of a voucher without bills unchanged, so old requests still replay', () => {
    // Pinned from the engine before bills existed. If this fails, retries of vouchers posted earlier would 409.
    expect(
      requestHash({
        voucherTypeId: 'type-1',
        voucherDate: '2026-06-01',
        currency: 'INR',
        narration: 'narr',
        lines: [
          { ledgerId: 'led-1', side: 'debit', minor: 100n },
          { ledgerId: 'led-2', side: 'credit', minor: 100n, narration: 'x' },
        ],
      }),
    ).toBe('3301f6e95592e3e01d0ba0b88dffe0fadb7f65b1c43f892e6c4ba4b49f0faa3b');
  });

  const base = {
    voucherTypeId: 't',
    voucherDate: '2026-06-01',
    currency: 'INR',
    narration: 'n',
    lines: [L('debit', 5n, 'a'), L('credit', 5n, 'b')],
  };

  it('is stable and 64 hex chars', () => {
    expect(requestHash(base)).toBe(requestHash({ ...base }));
    expect(requestHash(base)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('hashes a branch only when present, and a different branch is a different request', () => {
    const h = requestHash(base);
    expect(requestHash({ ...base, branchId: undefined })).toBe(h);
    expect(requestHash({ ...base, branchId: 'b1' })).not.toBe(h);
    expect(requestHash({ ...base, branchId: 'b1' })).not.toBe(
      requestHash({ ...base, branchId: 'b2' }),
    );
  });

  it('changes when anything that matters changes', () => {
    const h = requestHash(base);
    expect(requestHash({ ...base, voucherDate: '2026-06-02' })).not.toBe(h);
    expect(requestHash({ ...base, narration: 'x' })).not.toBe(h);
    expect(requestHash({ ...base, seriesId: 's' })).not.toBe(h);
    expect(requestHash({ ...base, reversalOfId: 'r' })).not.toBe(h);
    expect(
      requestHash({ ...base, source: { type: 'crm.invoice', id: '1' } }),
    ).not.toBe(h);
    expect(
      requestHash({
        ...base,
        lines: [L('debit', 6n, 'a'), L('credit', 6n, 'b')],
      }),
    ).not.toBe(h);
    expect(
      requestHash({
        ...base,
        lines: [L('credit', 5n, 'a'), L('debit', 5n, 'b')],
      }),
    ).not.toBe(h);
    expect(requestHash({ ...base, lines: [...base.lines].reverse() })).not.toBe(
      h,
    ); // order is part of the request
  });

  it('cannot be fooled by shifting characters between fields', () => {
    const a = requestHash({ ...base, narration: 'ab', currency: 'INR' });
    const b = requestHash({ ...base, narration: 'b', currency: 'INRa' });
    expect(a).not.toBe(b);
  });
});
