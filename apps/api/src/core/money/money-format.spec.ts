import {
  decimalToMinor,
  formatMoney,
  isSupportedCurrency,
  minorToDecimal,
} from '@boilerplate/contracts';
import { currency, exponentOf } from './currencies';
import { money, toMajorString } from './money';

describe('contracts money-format (UI helpers)', () => {
  it('minorToDecimal matches the API lib for every exponent', () => {
    for (const code of ['INR', 'JPY', 'KWD']) {
      for (const minor of [0n, 5n, -5n, 123456n, -1000n]) {
        expect(minorToDecimal(minor.toString(), code)).toBe(
          toMajorString(money(minor, currency(code))),
        );
      }
    }
    expect(exponentOf(currency('KWD'))).toBe(3);
  });
  it('decimalToMinor is exact and strict', () => {
    expect(decimalToMinor('1234.5', 'INR')).toBe('123450');
    expect(decimalToMinor('-0.05', 'INR')).toBe('-5');
    expect(decimalToMinor('-0.00', 'INR')).toBe('0');
    expect(decimalToMinor('12', 'JPY')).toBe('12');
    expect(decimalToMinor('.5', 'INR')).toBe('50');
    expect(decimalToMinor('0.123', 'INR')).toBeNull();
    expect(decimalToMinor('1.5', 'JPY')).toBeNull();
    expect(decimalToMinor('abc', 'INR')).toBeNull();
    expect(decimalToMinor('', 'INR')).toBeNull();
    expect(decimalToMinor('-', 'INR')).toBeNull();
    expect(decimalToMinor('9007199254740993.01', 'USD')).toBe(
      '900719925474099301',
    );
  });
  it('formats without floats and validates input', () => {
    expect(formatMoney('123456', 'USD', 'en-US')).toBe('$1,234.56');
    expect(formatMoney('900719925474099301', 'USD', 'en-US')).toBe(
      '$9,007,199,254,740,993.01',
    );
    expect(() => minorToDecimal('1.5', 'USD')).toThrow();
    expect(() => minorToDecimal('1', 'XXX')).toThrow();
    expect(isSupportedCurrency('INR')).toBe(true);
    expect(isSupportedCurrency('XXX')).toBe(false);
  });
});
