/**
 * The month a business year usually starts in where a currency is the national one. Only a starting value for new
 * books: the tenant can change it until a year is closed. A currency not listed keeps the calendar year.
 */
export const FISCAL_YEAR_START_BY_CURRENCY: Readonly<Record<string, number>> = {
  INR: 4,
};
