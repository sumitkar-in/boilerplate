import { gstinProblem } from '../../common/gstin';
import type { CompanyType } from '@boilerplate/contracts';

/** A broken company profile rule; the service maps it to 400. */
export class CompanyProfileError extends Error {}

/** Shapes of Indian registration numbers. Checked for shape only; a number is not verified with the authority. */
export const PAN_PATTERN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const TAN_PATTERN = /^[A-Z]{4}[0-9]{5}[A-Z]$/;
export const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const CIN_PATTERN = /^[LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}$/;
export const PIN_PATTERN = /^[1-9][0-9]{5}$/;

/** Company types that are registered with the Registrar of Companies and so carry a CIN. */
const REGISTERED_COMPANY_TYPES: readonly CompanyType[] = [
  'private_limited',
  'public_limited',
  'opc',
  'section_8',
];

export interface ProfileInput {
  companyType: CompanyType | null;
  panNumber: string | null;
  cinApplicable: boolean;
  cinNumber: string | null;
  tdsApplicable: boolean;
  tdsNumber: string | null;
  gstRegistered: boolean;
  gstNumber: string | null;
  gstRegistrationDate: string | null;
  gstStateCode: string | null;
  pinCode: string | null;
  formationDate: string | null;
  today: string;
}

const fail = (message: string): never => {
  throw new CompanyProfileError(message);
};

/**
 * The rules between the fields: a switch that is on needs its number, a number needs its switch, and the GST
 * number agrees with the PAN and the state code (the GSTIN is the state code, the PAN, then three characters).
 * Numbers are compared upper-case; the caller normalises them.
 */
export function validateProfile(p: ProfileInput): void {
  if (p.panNumber && !PAN_PATTERN.test(p.panNumber))
    fail('The PAN must be 5 letters, 4 digits and a letter');
  if (p.pinCode && !PIN_PATTERN.test(p.pinCode))
    fail('The PIN code must be 6 digits');
  if (p.formationDate && p.formationDate > p.today)
    fail('The formation date cannot be in the future');

  if (p.cinApplicable) {
    if (p.companyType && !REGISTERED_COMPANY_TYPES.includes(p.companyType))
      fail('A CIN applies only to a registered company');
    if (!p.cinNumber) fail('Enter the CIN');
    if (!CIN_PATTERN.test(p.cinNumber!))
      fail('The CIN is not in the right form');
  } else if (p.cinNumber) {
    fail('Turn on "CIN applicable" to keep a CIN');
  }

  if (p.tdsApplicable) {
    if (!p.tdsNumber) fail('Enter the TAN');
    if (!TAN_PATTERN.test(p.tdsNumber!))
      fail('The TAN is not in the right form');
  } else if (p.tdsNumber) {
    fail('Turn on "TDS applicable" to keep a TAN');
  }

  if (p.gstRegistered) {
    if (!p.gstNumber) fail('Enter the GST number');
    const gstin = p.gstNumber!;
    if (!GSTIN_PATTERN.test(gstin))
      fail('The GST number is not in the right form');
    const wrong = gstinProblem(gstin);
    if (wrong) fail(wrong);
    if (p.gstStateCode && gstin.slice(0, 2) !== p.gstStateCode)
      fail('The GST number must start with the GST state code');
    if (p.panNumber && gstin.slice(2, 12) !== p.panNumber)
      fail('The GST number must contain the PAN');
    if (!p.gstRegistrationDate) fail('Enter the GST registration date');
    if (p.gstRegistrationDate! > p.today)
      fail('The GST registration date cannot be in the future');
  } else if (p.gstNumber || p.gstRegistrationDate) {
    fail('Turn on "GST registered" to keep a GST number or date');
  }
}
