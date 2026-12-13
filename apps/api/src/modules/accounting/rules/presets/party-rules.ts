import type { PartyRegistrationType } from '@boilerplate/contracts';
import { RuleSet, type RuleFile } from '../../../../core/rules-runtime';

export interface PartyRulesData {
  /** Whether a party registered this way must, may or must not carry a tax id. */
  registrationTypes: Array<{
    code: PartyRegistrationType;
    taxId: 'required' | 'optional' | 'forbidden';
  }>;
  /** The shape of a tax id, and how many leading characters name the party's jurisdiction. Null = not checked. */
  idFormat: { pattern: string; prefixLength: number } | null;
}

/**
 * Planning default for a split consumption tax with a 15-character registration number whose first two
 * characters are the jurisdiction code. Not a statement of any current law: an adviser verifies it per tenant.
 */
export const PARTY_RULES: RuleFile<PartyRulesData> = {
  code: 'accounting.party.registration.sample',
  version: 1,
  effectiveFrom: '2017-07-01',
  verified: false,
  source: 'TAX.md sample parameters; not a statement of any current law',
  data: {
    registrationTypes: [
      { code: 'regular', taxId: 'required' },
      { code: 'composition', taxId: 'required' },
      { code: 'unregistered', taxId: 'forbidden' },
      { code: 'special_zone', taxId: 'required' },
      { code: 'export', taxId: 'optional' },
    ],
    idFormat: {
      pattern: '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$',
      prefixLength: 2,
    },
  },
};

export const PARTY_RULE_SET = new RuleSet([PARTY_RULES]);
