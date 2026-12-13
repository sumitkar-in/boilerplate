import { currency } from '../../../core/money';
import {
  RetailRuleError,
  assertPaid,
  billTotal,
  lineAmount,
  purchaseStatus,
  receive,
  remainingQty,
  scaleQty,
  showQty,
  splitByStock,
} from './retail';

const inr = currency('INR');

describe('quantities', () => {
  it('scales exactly and shows without trailing zeros', () => {
    expect(scaleQty('2.5')).toBe(25_000n);
    expect(scaleQty('3')).toBe(30_000n);
    expect(showQty(25_000n)).toBe('2.5');
    expect(showQty(30_000n)).toBe('3');
    expect(showQty(1n)).toBe('0.0001');
  });
  it('refuses nonsense', () => {
    for (const bad of ['0', '0.0000', '-1', 'x', '1.00001', '', '1,5'])
      expect(() => scaleQty(bad)).toThrow(RetailRuleError);
  });
});

describe('line amounts', () => {
  it('multiplies and rounds once', () => {
    expect(lineAmount('2.5', 1_000n, inr, 'HALF_UP')).toBe(2_500n);
    expect(lineAmount('3', 333n, inr, 'HALF_UP')).toBe(999n);
    // 0.5 x 3 = 1.5 minor units, exactly on the half: the mode decides.
    expect(lineAmount('0.5', 3n, inr, 'HALF_UP')).toBe(2n);
    expect(lineAmount('0.5', 3n, inr, 'HALF_EVEN')).toBe(2n);
    expect(lineAmount('0.5', 3n, inr, 'DOWN')).toBe(1n);
  });
  it('refuses a negative price and allows a free item', () => {
    expect(() => lineAmount('1', -1n, inr, 'HALF_UP')).toThrow(RetailRuleError);
    expect(lineAmount('1', 0n, inr, 'HALF_UP')).toBe(0n);
  });
});

describe('payment at the counter', () => {
  it('adds net amounts and tax', () => {
    expect(billTotal({ itemMinor: [1_000n, 500n], taxMinor: [90n, 45n] })).toBe(
      1_635n,
    );
    expect(billTotal({ itemMinor: [700n], taxMinor: [] })).toBe(700n);
  });
  it('needs payments that equal the total', () => {
    expect(() => assertPaid(1_635n, [1_000n, 635n])).not.toThrow();
    expect(() => assertPaid(1_635n, [1_000n])).toThrow(/must equal/);
    expect(() => assertPaid(1_635n, [2_000n])).toThrow(/must equal/);
    expect(() => assertPaid(1_635n, [1_635n, 0n])).toThrow(/above nil/);
    expect(() => assertPaid(1_635n, [])).toThrow(/must equal/);
  });
});

describe('goods received', () => {
  it('tracks what is still to arrive', () => {
    expect(remainingQty('10', '0')).toBe(100_000n);
    expect(remainingQty('10', '4')).toBe(60_000n);
    expect(remainingQty('10', '10')).toBe(0n);
  });
  it('adds a receipt and refuses an over-receipt', () => {
    expect(receive('10', '0', '4')).toBe('4');
    expect(receive('10', '4', '6')).toBe('10');
    expect(receive('2.5', '1', '0.5')).toBe('1.5');
    expect(() => receive('10', '4', '6.0001')).toThrow(/still to arrive/);
    expect(() => receive('10', '10', '1')).toThrow(/Only 0/);
  });
  it('is open, partly received, then received', () => {
    const l = (ordered: string, received: string) => ({ ordered, received });
    expect(purchaseStatus([l('5', '0'), l('2', '0')])).toBe('open');
    expect(purchaseStatus([l('5', '5'), l('2', '0')])).toBe('partly_received');
    expect(purchaseStatus([l('5', '3'), l('2', '2')])).toBe('partly_received');
    expect(purchaseStatus([l('5', '5'), l('2', '2')])).toBe('received');
  });
});

describe('splitByStock', () => {
  it('issues what is on hand and leaves the rest unissued', () => {
    expect(splitByStock('5', 30000n)).toEqual({ issue: 30000n, short: 20000n });
    expect(splitByStock('2', 30000n)).toEqual({ issue: 20000n, short: 0n });
  });
  it('issues nothing when nothing, or less than nothing, is on hand', () => {
    expect(splitByStock('1.5', 0n)).toEqual({ issue: 0n, short: 15000n });
    expect(splitByStock('1', -5000n)).toEqual({ issue: 0n, short: 10000n });
  });
});
