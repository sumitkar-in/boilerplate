import { PARTY_RULES } from '../rules/presets/party-rules';
import { assertDetailsConsistent } from './party-details';
import { PartyRuleError } from './party';

const rules = PARTY_RULES.data;
const ID = '27ABCDE1234F1Z5';
const check =
  (
    registrationType: string | null,
    taxId: string | null,
    jurisdictionCode: string | null = null,
  ) =>
  () =>
    assertDetailsConsistent(rules, {
      registrationType,
      taxId,
      jurisdictionCode,
    });

describe('assertDetailsConsistent', () => {
  it('does not check a party with no registration type chosen', () => {
    expect(check(null, null)).not.toThrow();
    expect(check(null, 'anything')).not.toThrow();
  });
  it('requires a tax id for a regular party and refuses one for an unregistered party', () => {
    expect(check('regular', ID)).not.toThrow();
    expect(check('regular', null)).toThrow(PartyRuleError);
    expect(check('unregistered', null)).not.toThrow();
    expect(check('unregistered', ID)).toThrow(PartyRuleError);
    expect(check('export', null)).not.toThrow();
    expect(check('export', ID)).not.toThrow();
  });
  it('checks the format, case-insensitively', () => {
    expect(check('regular', ID.toLowerCase())).not.toThrow();
    expect(check('regular', '27ABCDE1234F1Z')).toThrow(PartyRuleError);
    expect(check('regular', 'XXABCDE1234F1Z5')).toThrow(PartyRuleError);
  });
  it('matches the tax id prefix to the jurisdiction when the party has one', () => {
    expect(check('regular', ID, '27')).not.toThrow();
    expect(check('regular', ID, '29')).toThrow(PartyRuleError);
  });
  it('rejects an unknown registration type', () => {
    expect(check('mystery', null)).toThrow(PartyRuleError);
  });
});
