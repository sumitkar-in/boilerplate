const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const GSTIN_SHAPE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

/** The 15th character a GSTIN must end with, worked out from the first 14 (mod 36, weights 1 and 2). */
export function gstinCheckDigit(first14: string): string {
  const base = ALPHABET.length;
  let sum = 0;
  for (let i = 0; i < first14.length; i += 1) {
    const product = ALPHABET.indexOf(first14[i]) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / base) + (product % base);
  }
  return ALPHABET[(base - (sum % base)) % base];
}

/** Why a number shaped like a GSTIN is wrong, or null. Anything of another shape is not judged here. */
export function gstinProblem(value: string | null | undefined): string | null {
  const id = value?.trim().toUpperCase();
  if (!id || !GSTIN_SHAPE.test(id)) return null;
  return gstinCheckDigit(id.slice(0, 14)) === id[14]
    ? null
    : 'That GSTIN has a wrong check digit: compare it with the certificate';
}

export const isGstin = (value: string | null | undefined): boolean =>
  GSTIN_SHAPE.test(value?.trim().toUpperCase() ?? '');
