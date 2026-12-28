import {
  decimalsForCurrency,
  formatMinorUnits,
  localDay,
} from "@boilerplate/ui-common";

/** `INR 1,200.00` from minor units, in the user's language. */
export const money = (minor: string, currency: string, locale: string) =>
  `${currency} ${formatMinorUnits(minor, locale, decimalsForCurrency(currency))}`;

export const today = () => localDay();
