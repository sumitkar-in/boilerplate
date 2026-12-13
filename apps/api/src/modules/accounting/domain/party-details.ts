import { PartyRuleError } from './party';
import type { PartyRulesData } from '../rules/presets/party-rules';

export type DetailsCheck = {
  registrationType: string | null;
  taxId: string | null;
  /** The party's jurisdiction from its tax profile, when it has one. */
  jurisdictionCode: string | null;
};

/**
 * Checks a party's registration type against its tax id and jurisdiction, using rule data. A party with no
 * registration type chosen is not checked, so existing parties stay valid. Throws PartyRuleError.
 */
export function assertDetailsConsistent(
  rules: PartyRulesData,
  c: DetailsCheck,
): void {
  if (c.registrationType === null) return;
  const rule = rules.registrationTypes.find(
    (r) => r.code === c.registrationType,
  );
  if (!rule) {
    throw new PartyRuleError(
      `Registration type must be one of: ${rules.registrationTypes.map((r) => r.code).join(', ')}`,
    );
  }
  const taxId = c.taxId?.trim().toUpperCase() || null;
  if (rule.taxId === 'required' && !taxId) {
    throw new PartyRuleError(`A ${rule.code} party needs a tax id`);
  }
  if (rule.taxId === 'forbidden' && taxId) {
    throw new PartyRuleError(`A ${rule.code} party cannot have a tax id`);
  }
  if (!taxId || !rules.idFormat) return;
  const { pattern, prefixLength: n } = rules.idFormat;
  if (!new RegExp(pattern).test(taxId)) {
    throw new PartyRuleError('The tax id is not in the expected format');
  }
  if (
    c.jurisdictionCode &&
    taxId.slice(0, n) !== c.jurisdictionCode.toUpperCase()
  ) {
    throw new PartyRuleError(
      "The tax id must start with the party's jurisdiction code",
    );
  }
}
