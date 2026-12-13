import { reconcile, type BookEntry } from './reconciliation';

const entry = (
  voucherId: string,
  amount: bigint,
  matchedLineId: string | null = null,
  opening = false,
): BookEntry => ({ voucherId, lineNo: 1, amount, matchedLineId, opening });

describe('reconciliation', () => {
  it('explains the gap by uncleared entries and unbooked bank lines', () => {
    const r = reconcile(
      1000n,
      [
        { id: 'receipt', amount: 500n },
        { id: 'charge', amount: -20n },
      ],
      [
        entry('open', 1000n, null, true),
        entry('sale', 500n, 'receipt'),
        entry('cheque', -300n),
      ],
    );
    expect(r).toMatchObject({
      statement: 1480n,
      book: 1200n,
      unclearedTotal: -300n,
      unbookedTotal: -20n,
      difference: 0n,
    });
  });

  it('shows an opening balance that does not agree', () => {
    expect(
      reconcile(1000n, [], [entry('o', 900n, null, true)]).difference,
    ).toBe(100n);
  });
});
