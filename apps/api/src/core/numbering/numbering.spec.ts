import { assertSeriesKeys, formatNumber } from './format';

describe('formatNumber', () => {
  it('pads and prefixes', () => {
    expect(formatNumber('INV/2026-27/', 42n, 5)).toBe('INV/2026-27/00042');
    expect(formatNumber('', 7n, 0)).toBe('7');
    expect(formatNumber('V-', 123456n, 3)).toBe('V-123456');
  });
  it('rejects zero, negatives and bad padding', () => {
    expect(() => formatNumber('', 0n, 3)).toThrow();
    expect(() => formatNumber('', -1n, 3)).toThrow();
    expect(() => formatNumber('', 1n, -1)).toThrow();
    expect(() => formatNumber('', 1n, 21)).toThrow();
    expect(() => formatNumber('', 1n, 1.5)).toThrow();
  });
});

describe('assertSeriesKeys', () => {
  it('accepts safe keys and empty period', () => {
    expect(() =>
      assertSeriesKeys('accounting.sales-invoice', '2026-27'),
    ).not.toThrow();
    expect(() => assertSeriesKeys('payroll.run', '')).not.toThrow();
  });
  it('rejects unsafe keys', () => {
    expect(() => assertSeriesKeys('Bad Key', '')).toThrow();
    expect(() => assertSeriesKeys('ok', 'x'.repeat(17))).toThrow();
    expect(() => assertSeriesKeys('ok', "a'b")).toThrow();
  });
});
