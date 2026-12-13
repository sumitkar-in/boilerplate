import { currency } from '../../../core/money';
import { formatQuantity, parseQuantity } from './quantity';
import { lineValue, outValue, type Rounding } from './valuation';

describe('quantities', () => {
  it('parses and prints a scaled quantity exactly', () => {
    expect(parseQuantity('2.5', 3)).toBe(2500n);
    expect(parseQuantity('-7', 0)).toBe(-7n);
    expect(formatQuantity(2500n, 3)).toBe('2.500');
    expect(formatQuantity(-5n, 2)).toBe('-0.05');
  });
  it('refuses more decimals than the unit allows', () => {
    expect(() => parseQuantity('1.5', 0)).toThrow('decimal places');
    expect(() => parseQuantity('1e3', 2)).toThrow('not a quantity');
  });
});

describe('weighted average', () => {
  const r: Rounding = { currency: currency('INR'), mode: 'HALF_EVEN' };
  it('values a line at quantity x unit cost, rounded once', () => {
    expect(lineValue(2500n, 333n, 3, r)).toBe(832n);
  });
  it('takes the average out, and all of the value with all of the stock', () => {
    const level = { qty: 3n, value: 100n };
    const first = outValue(level, 1n, r);
    expect(first).toBe(33n);
    const rest = { qty: 2n, value: 100n - first };
    expect(outValue(rest, 2n, r)).toBe(67n);
  });
  it('has no average with nothing on hand', () => {
    expect(outValue({ qty: 0n, value: 0n }, 5n, r)).toBe(0n);
  });
});
