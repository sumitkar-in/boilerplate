import {
  dispatchJournal,
  receiptJournal,
  receiptSplit,
  transferStatus,
  TransferRuleError,
  type TransferLineState,
} from './transfer';

const rounding = { currency: 'INR', mode: 'HALF_UP' } as const;
const line = (over: Partial<TransferLineState> = {}): TransferLineState => ({
  qtySent: 3000n,
  qtyReceived: 0n,
  qtyShort: 0n,
  valueSentMinor: 1000n,
  valueReleasedMinor: 0n,
  ...over,
});

describe('transfer receipt split', () => {
  it('releases the whole value for a full receipt', () => {
    expect(receiptSplit(line(), 3000n, 0n, rounding)).toEqual({
      releasedMinor: 1000n,
      receivedMinor: 1000n,
      shortMinor: 0n,
    });
  });

  it('never loses a minor unit across partial receipts', () => {
    const first = receiptSplit(line(), 1000n, 0n, rounding);
    expect(first.releasedMinor).toBe(333n);
    const second = receiptSplit(
      line({
        qtyReceived: 1000n,
        valueReleasedMinor: first.releasedMinor,
      }),
      1000n,
      0n,
      rounding,
    );
    const third = receiptSplit(
      line({
        qtyReceived: 2000n,
        valueReleasedMinor: first.releasedMinor + second.releasedMinor,
      }),
      1000n,
      0n,
      rounding,
    );
    expect(
      first.releasedMinor + second.releasedMinor + third.releasedMinor,
    ).toBe(1000n);
  });

  it('writes a shortage off at the same average', () => {
    expect(receiptSplit(line(), 2000n, 1000n, rounding)).toEqual({
      releasedMinor: 1000n,
      receivedMinor: 667n,
      shortMinor: 333n,
    });
    expect(receiptSplit(line(), 0n, 3000n, rounding).receivedMinor).toBe(0n);
  });

  it('refuses more than is in transit, and an empty receipt', () => {
    expect(() => receiptSplit(line(), 3001n, 0n, rounding)).toThrow(
      TransferRuleError,
    );
    expect(() =>
      receiptSplit(line({ qtyReceived: 2000n }), 500n, 600n, rounding),
    ).toThrow(TransferRuleError);
    expect(() => receiptSplit(line(), 0n, 0n, rounding)).toThrow(
      TransferRuleError,
    );
  });
});

describe('transfer status and journals', () => {
  it('moves from dispatched to partially received to received', () => {
    const a = { qtySent: 5n, qtyReceived: 0n, qtyShort: 0n };
    expect(transferStatus([a])).toBe('dispatched');
    expect(transferStatus([{ ...a, qtyReceived: 2n }])).toBe(
      'partially_received',
    );
    expect(transferStatus([{ ...a, qtyReceived: 4n, qtyShort: 1n }])).toBe(
      'received',
    );
    expect(transferStatus([{ ...a, qtyReceived: 5n }, a])).toBe(
      'partially_received',
    );
  });

  it('hands value to transit and takes it back, with a loss for a shortage', () => {
    expect(dispatchJournal(500n)).toEqual([
      { role: 'stock_in_transit', side: 'debit', minor: 500n },
      { role: 'inventory', side: 'credit', minor: 500n },
    ]);
    const lines = receiptJournal(300n, 100n);
    const debit = lines.filter((l) => l.side === 'debit');
    const credit = lines.filter((l) => l.side === 'credit');
    expect(debit.reduce((s, l) => s + l.minor, 0n)).toBe(400n);
    expect(credit).toEqual([
      { role: 'stock_in_transit', side: 'credit', minor: 400n },
    ]);
    expect(receiptJournal(0n, 0n)).toEqual([]);
    expect(dispatchJournal(0n)).toEqual([]);
  });
});
