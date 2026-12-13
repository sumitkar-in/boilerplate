import {
  BillRuleError,
  billDirection,
  normalizeBillNo,
  resolveDueDate,
} from './bill';

describe('billDirection', () => {
  it('a debit to a receivable ledger and a credit to a payable ledger raise bills', () => {
    expect(billDirection('debit', 'receivable')).toBe('receivable');
    expect(billDirection('credit', 'payable')).toBe('payable');
  });
  it('the opposite sides are settlements, not bills', () => {
    expect(() => billDirection('credit', 'receivable')).toThrow(BillRuleError);
    expect(() => billDirection('debit', 'payable')).toThrow(BillRuleError);
  });
});

describe('normalizeBillNo', () => {
  it('trims and bounds the number', () => {
    expect(normalizeBillNo('  INV-001 ')).toBe('INV-001');
    expect(normalizeBillNo('x'.repeat(64))).toHaveLength(64);
    for (const bad of ['', '   ', 'x'.repeat(65)]) {
      expect(() => normalizeBillNo(bad)).toThrow(BillRuleError);
    }
  });
});

describe('resolveDueDate', () => {
  it('defaults to the bill date and accepts the same day or later', () => {
    expect(resolveDueDate('2026-06-01')).toBe('2026-06-01');
    expect(resolveDueDate('2026-06-01', '2026-06-01')).toBe('2026-06-01');
    expect(resolveDueDate('2026-06-01', '2026-07-01')).toBe('2026-07-01');
  });
  it('rejects an earlier or impossible date', () => {
    expect(() => resolveDueDate('2026-06-01', '2026-05-31')).toThrow(/before/);
    expect(() => resolveDueDate('2026-06-01', '2026-02-30')).toThrow(
      BillRuleError,
    );
    expect(() => resolveDueDate('2026-06-01', 'soon')).toThrow(BillRuleError);
  });
});
