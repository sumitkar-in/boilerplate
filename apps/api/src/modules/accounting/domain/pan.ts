/** Indian PAN: its shape, the payee type its fourth letter gives, and the mask shown everywhere. */
const PAN = /^[A-Z]{3}[ABCFGHJLPT][A-Z][0-9]{4}[A-Z]$/;

const TYPES: Record<string, string> = {
  P: 'individual',
  C: 'company',
  H: 'huf',
  F: 'firm',
  T: 'trust',
};

export const isPan = (value: string) => PAN.test(value);
export const payeeType = (pan: string) => TYPES[pan[3]] ?? 'other';
export const maskPan = (pan: string) => `XXXXXX${pan.slice(6)}`;
/** A GSTIN carries its holder's PAN in characters 3 to 12. */
export const panOfGstin = (gstin: string) => gstin.slice(2, 12);
