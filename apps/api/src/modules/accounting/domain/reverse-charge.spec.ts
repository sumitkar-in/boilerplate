import {
  paidExpenseLines,
  purchaseInvoiceLines,
  purchaseReturnLines,
} from './invoice';
import type { DraftLine } from './voucher';

const items = [{ ledgerId: 'cost', minor: 1000n }];
const tax = [{ ledgerId: 'input', minor: 180n }];
const owed = [{ ledgerId: 'liability', minor: 180n }];
const sum = (lines: DraftLine[], side: 'debit' | 'credit') =>
  lines.filter((l) => l.side === side).reduce((s, l) => s + l.minor, 0n);
const of = (lines: DraftLine[], id: string) =>
  lines.find((l) => l.ledgerId === id)?.minor;

describe('reverse charge', () => {
  it('owes the vendor the items only and balances', () => {
    const lines = purchaseInvoiceLines({
      partyLedgerId: 'vendor',
      billNo: 'B1',
      items,
      tax,
      selfAssessed: owed,
    });
    expect(of(lines, 'vendor')).toBe(1000n);
    expect(of(lines, 'liability')).toBe(180n);
    expect(sum(lines, 'debit')).toBe(sum(lines, 'credit'));
  });
  it('reverses both sides on a return', () => {
    const lines = purchaseReturnLines({
      partyLedgerId: 'vendor',
      items,
      tax,
      selfAssessed: owed,
    });
    expect(of(lines, 'vendor')).toBe(1000n);
    expect(lines.find((l) => l.ledgerId === 'liability')?.side).toBe('debit');
    expect(sum(lines, 'debit')).toBe(sum(lines, 'credit'));
  });
  it('pays an expense without the tax', () => {
    const lines = paidExpenseLines({
      paidFromLedgerId: 'bank',
      items,
      tax,
      selfAssessed: owed,
    });
    expect(of(lines, 'bank')).toBe(1000n);
  });
});
