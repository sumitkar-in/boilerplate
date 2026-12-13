import { isSupportedCurrency } from '@boilerplate/contracts';
import {
  registerDecorator,
  type ValidationArguments,
  type ValidationOptions,
} from 'class-validator';
import { MAX_DB_MINOR } from './money';

const MINOR_PATTERN = /^-?\d+$/;

export function isMoneyMinor(value: unknown): boolean {
  if (typeof value !== 'string' || !MINOR_PATTERN.test(value)) return false;
  const n = BigInt(value);
  return n <= MAX_DB_MINOR && n >= -MAX_DB_MINOR;
}

export function isCurrencyCode(value: unknown): boolean {
  return typeof value === 'string' && isSupportedCurrency(value);
}

function decorator(
  name: string,
  check: (v: unknown) => boolean,
  message: string,
) {
  return (options?: ValidationOptions) =>
    (target: object, propertyName: string) =>
      registerDecorator({
        name,
        target: target.constructor,
        propertyName,
        options: {
          message: (a: ValidationArguments) => `${a.property} ${message}`,
          ...options,
        },
        validator: { validate: (v: unknown) => check(v) },
      });
}

/** Amount in minor units as a string: ^-?\d+$ within the 64-bit DB bound (M10, M11). */
export const IsMoneyMinor = decorator(
  'isMoneyMinor',
  isMoneyMinor,
  'must be a string of integer minor units',
);

/** ISO 4217 code from the supported list. */
export const IsCurrencyCode = decorator(
  'isCurrencyCode',
  isCurrencyCode,
  'must be a supported ISO 4217 currency code',
);
