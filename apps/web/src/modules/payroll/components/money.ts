import { decimalsForCurrency, formatMinorUnits } from "@boilerplate/ui-common";

/** `INR 1,200.00` from minor units, in the user's language. */
export const money = (minor: string, currency: string, locale: string) =>
  `${currency} ${formatMinorUnits(minor, locale, decimalsForCurrency(currency))}`;

export const thisMonth = () => new Date().toISOString().slice(0, 7);

/** A browser download of a blob already in memory. */
export function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}
