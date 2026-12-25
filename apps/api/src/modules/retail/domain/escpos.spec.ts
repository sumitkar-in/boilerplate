import { columns, drawerKick, plain, receipt } from './escpos';

describe('escpos', () => {
  it('lets no control character from a name reach the printer', () => {
    expect(plain('Tea\x1bp\x00 ₹ Café')).toBe('Tea p  ? Cafe');
  });

  it('keeps the amount at the right edge and wraps a long name', () => {
    expect(columns('Tea', '10.00', 12)).toEqual(['Tea    10.00']);
    const lines = columns('Green tea large pack', '10.00', 12);
    expect(lines.every((l) => l.length <= 12)).toBe(true);
    expect(lines.at(-1)!.endsWith('10.00')).toBe(true);
  });

  it('opens the drawer only when asked', () => {
    const kick = drawerKick().subarray(2);
    expect(receipt([], 32, false).includes(kick)).toBe(false);
    expect(receipt([], 32, true).includes(kick)).toBe(true);
  });
});
