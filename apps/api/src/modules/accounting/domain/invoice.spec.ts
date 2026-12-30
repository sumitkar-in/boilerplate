import {
  assertNature,
  InvoiceRuleError,
  ITEM_NATURES,
  MAX_ITEMS,
  paidExpenseLines,
  purchaseInvoiceLines,
  purchaseReturnLines,
  salesInvoiceLines,
  roundingOf,
  salesReturnLines,
  sumItems,
} from './invoice';
import { requestHash, validateVoucher, type DraftLine } from './voucher';

const item = (ledgerId: string, minor: bigint, narration?: string) => ({
  ledgerId,
  minor,
  narration,
});
const sums = (lines: DraftLine[]) => ({
  debit: lines
    .filter((l) => l.side === 'debit')
    .reduce((s, l) => s + l.minor, 0n),
  credit: lines
    .filter((l) => l.side === 'credit')
    .reduce((s, l) => s + l.minor, 0n),
});

describe('invoice domain', () => {
  it('sales: one receivable debit carrying the bill, one credit per item, balanced', () => {
    const lines = salesInvoiceLines({
      partyLedgerId: 'p',
      items: [item('i1', 100n), item('i2', 250n, 'Setup')],
      dueDate: '2026-07-31',
    });
    expect(lines[0]).toEqual({
      ledgerId: 'p',
      side: 'debit',
      minor: 350n,
      bill: { dueDate: '2026-07-31' },
    });
    expect(lines.slice(1).map((l) => [l.ledgerId, l.side, l.minor])).toEqual([
      ['i1', 'credit', 100n],
      ['i2', 'credit', 250n],
    ]);
    expect(lines[2].narration).toBe('Setup');
    expect(sums(lines)).toEqual({ debit: 350n, credit: 350n });
    expect(validateVoucher(lines).total).toBe(350n);
    // the bill block has no billNo: the voucher number is used
    expect(lines[0].bill?.billNo).toBeUndefined();
  });

  it('purchase: items debit, the vendor payable credit carries the vendor invoice number', () => {
    const lines = purchaseInvoiceLines({
      partyLedgerId: 'v',
      billNo: 'V-77',
      items: [item('e1', 40n), item('e2', 60n)],
    });
    expect(lines.map((l) => [l.ledgerId, l.side, l.minor])).toEqual([
      ['e1', 'debit', 40n],
      ['e2', 'debit', 60n],
      ['v', 'credit', 100n],
    ]);
    expect(lines[2].bill).toEqual({ billNo: 'V-77' });
    expect(validateVoucher(lines).total).toBe(100n);
  });

  it('paid expense: items debit, cash or bank credit, no bill', () => {
    const lines = paidExpenseLines({
      paidFromLedgerId: 'cash',
      items: [item('e1', 5n)],
    });
    expect(lines.some((l) => l.bill)).toBe(false);
    expect(sums(lines)).toEqual({ debit: 5n, credit: 5n });
  });

  it('sums are exact beyond 2^53 and never exceed the database range', () => {
    const big = 2n ** 60n;
    expect(sumItems([item('a', big), item('b', 1n)])).toBe(big + 1n);
    expect(() =>
      sumItems([item('a', 9_000_000_000_000_000_000n), item('b', 1n)]),
    ).toThrow(/too large/);
  });

  it('rejects no items, too many items, and non-positive amounts', () => {
    expect(() => sumItems([])).toThrow(InvoiceRuleError);
    expect(() =>
      sumItems(Array.from({ length: MAX_ITEMS + 1 }, () => item('a', 1n))),
    ).toThrow(/At most/);
    expect(() => sumItems([item('a', 0n)])).toThrow(/Item 1/);
    expect(() => sumItems([item('a', 5n), item('b', -1n)])).toThrow(/Item 2/);
  });

  it('sales return: items and tax debit, receivable credits with no bill, balanced', () => {
    const lines = salesReturnLines({
      partyLedgerId: 'p',
      items: [item('i1', 100n), item('i2', 200n, 'Damaged box')],
      tax: [item('gst', 54n)],
    });
    expect(lines.slice(0, 3).map((l) => [l.ledgerId, l.side, l.minor])).toEqual(
      [
        ['i1', 'debit', 100n],
        ['i2', 'debit', 200n],
        ['gst', 'debit', 54n],
      ],
    );
    expect(lines[1].narration).toBe('Damaged box');
    expect(lines[3]).toEqual({
      ledgerId: 'p',
      side: 'credit',
      minor: 354n,
    });
    expect(lines.some((l) => l.bill)).toBe(false);
    expect(sums(lines)).toEqual({ debit: 354n, credit: 354n });
    expect(validateVoucher(lines).total).toBe(354n);
  });

  it('purchase return: payable debits with no bill, items and tax credit, balanced', () => {
    const lines = purchaseReturnLines({
      partyLedgerId: 'v',
      items: [item('e1', 40n), item('e2', 60n, 'Defective batch')],
      tax: [item('gst', 18n)],
    });
    expect(lines[0]).toEqual({
      ledgerId: 'v',
      side: 'debit',
      minor: 118n,
    });
    expect(lines.slice(1).map((l) => [l.ledgerId, l.side, l.minor])).toEqual([
      ['e1', 'credit', 40n],
      ['e2', 'credit', 60n],
      ['gst', 'credit', 18n],
    ]);
    expect(lines[2].narration).toBe('Defective batch');
    expect(lines.some((l) => l.bill)).toBe(false);
    expect(sums(lines)).toEqual({ debit: 118n, credit: 118n });
    expect(validateVoucher(lines).total).toBe(118n);
  });

  it('rounds a document to the rupee and books the difference', () => {
    expect(roundingOf(10_049n, 100n)).toBe(-49n);
    expect(roundingOf(10_050n, 100n)).toBe(50n);
    expect(roundingOf(10_000n, 100n)).toBe(0n);
    const roundOff = { ledgerId: 'r', unitMinor: 100n };
    const up = salesInvoiceLines({
      partyLedgerId: 'p',
      items: [item('i', 10_060n)],
      roundOff,
    });
    expect(up[0].minor).toBe(10_100n);
    expect(up.at(-1)).toEqual({ ledgerId: 'r', side: 'credit', minor: 40n });
    expect(sums(up)).toEqual({ debit: 10_100n, credit: 10_100n });
    const down = purchaseInvoiceLines({
      partyLedgerId: 'v',
      billNo: 'R-1',
      items: [item('e', 10_020n)],
      deducted: [item('tds', 1_000n)],
      roundOff,
    });
    // The vendor billed 100.20, asks for 100.00, and 10.00 is deducted.
    expect(down.at(-1)!.minor).toBe(9_000n);
    expect(sums(down)).toEqual({ debit: 10_020n, credit: 10_020n });
    const whole = salesInvoiceLines({
      partyLedgerId: 'p',
      items: [item('i', 10_000n)],
      roundOff,
    });
    expect(whole).toHaveLength(2);
  });

  it('checks ledger natures per document', () => {
    expect(() =>
      assertNature('Item', 'income', ITEM_NATURES.sales),
    ).not.toThrow();
    expect(() =>
      assertNature('Item', 'income', ITEM_NATURES.sales_return),
    ).not.toThrow();
    expect(() =>
      assertNature('Item', 'expense', ITEM_NATURES.sales_return),
    ).toThrow(/income/);
    expect(() =>
      assertNature('Item', 'asset', ITEM_NATURES.purchase_return),
    ).not.toThrow();
    expect(() =>
      assertNature('Item', 'income', ITEM_NATURES.purchase_return),
    ).toThrow(/expense or asset/);
    expect(() => assertNature('Item', 'expense', ITEM_NATURES.sales)).toThrow(
      /income/,
    );
    expect(() =>
      assertNature('Item', 'asset', ITEM_NATURES.purchase),
    ).not.toThrow();
    expect(() => assertNature('Item', 'income', ITEM_NATURES.purchase)).toThrow(
      /expense or asset/,
    );
    expect(() => assertNature('Item', 'asset', ITEM_NATURES.expense)).toThrow(
      /expense/,
    );
  });

  it('a sales bill without a number hashes differently from one with a number, and stably', () => {
    const base = {
      voucherTypeId: 't',
      voucherDate: '2026-06-01',
      currency: 'INR',
      narration: '',
    };
    const auto = (due?: string) =>
      requestHash({
        ...base,
        lines: salesInvoiceLines({
          partyLedgerId: 'p',
          items: [item('i', 10n)],
          dueDate: due,
        }),
      });
    const named = requestHash({
      ...base,
      lines: [
        { ledgerId: 'p', side: 'debit', minor: 10n, bill: { billNo: 'X' } },
        { ledgerId: 'i', side: 'credit', minor: 10n },
      ],
    });
    expect(auto()).toBe(auto());
    expect(auto()).not.toBe(auto('2026-07-01'));
    expect(auto()).not.toBe(named);
  });
});
