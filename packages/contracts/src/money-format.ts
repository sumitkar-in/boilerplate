import { CURRENCY_EXPONENTS, type SupportedCurrency } from "./currencies";

/**
 * Framework-free money display/input helpers shared by web and mobile. All string/bigint math:
 * amounts are minor-unit strings and never pass through a JS number (rules M1, M12, M13).
 */
const exponent = (currency: string): number => {
  const e = (CURRENCY_EXPONENTS as Record<string, number>)[currency];
  if (e === undefined) throw new Error(`Unsupported currency: ${currency}`);
  return e;
};

export const isSupportedCurrency = (c: string): c is SupportedCurrency =>
  Object.prototype.hasOwnProperty.call(CURRENCY_EXPONENTS, c);

/** "123456" + INR -> "1234.56" (plain decimal, not localised). */
export function minorToDecimal(minor: string, currency: string): string {
  if (!/^-?\d+$/.test(minor)) throw new Error(`Invalid minor amount: ${minor}`);
  const exp = exponent(currency);
  const negative = minor.startsWith("-");
  const digits = (negative ? minor.slice(1) : minor)
    .replace(/^0+(?=\d)/, "")
    .padStart(exp + 1, "0");
  const body =
    exp === 0 ? digits : `${digits.slice(0, -exp)}.${digits.slice(-exp)}`;
  return negative && /[1-9]/.test(body) ? `-${body}` : body;
}

/** Localised display only; never parse the result back (M13). */
export function formatMoney(
  minor: string,
  currency: string,
  locale?: string,
): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(
    minorToDecimal(minor, currency) as unknown as number,
  );
}

/**
 * User-typed plain decimal ("1234.5", "-0.05") -> minor-unit string, or null when invalid or when it has
 * more fractional digits than the currency allows (no silent rounding in the UI).
 */
export function decimalToMinor(text: string, currency: string): string | null {
  const m = /^(-?)(\d*)(?:\.(\d*))?$/.exec(text.trim());
  if (!m || (m[2] === "" && !m[3])) return null;
  const exp = exponent(currency);
  const frac = m[3] ?? "";
  if (frac.length > exp) return null;
  const digits = `${m[2] || "0"}${frac.padEnd(exp, "0")}`.replace(
    /^0+(?=\d)/,
    "",
  );
  return m[1] && /[1-9]/.test(digits) ? `-${digits}` : digits;
}
