import { CURRENCY_EXPONENTS } from '@boilerplate/contracts';
import { InvalidMoneyError } from './errors';

export type CurrencyCode = string & { readonly __brand: 'CurrencyCode' };

export function currency(code: string): CurrencyCode {
  if (!Object.prototype.hasOwnProperty.call(CURRENCY_EXPONENTS, code)) {
    throw new InvalidMoneyError(`Unsupported currency: ${code}`);
  }
  return code as CurrencyCode;
}

export function exponentOf(code: CurrencyCode): number {
  return CURRENCY_EXPONENTS[code as keyof typeof CURRENCY_EXPONENTS];
}
