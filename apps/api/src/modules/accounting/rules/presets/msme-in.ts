import type { MsmeClass } from '@boilerplate/contracts';
import { RuleSet, type RuleFile } from '../../../../core/rules-runtime';

export interface MsmeRuleData {
  /** The suppliers who must be paid in time. */
  classes: MsmeClass[];
  /** Days to pay when none were agreed in writing, and the most that can be agreed. */
  daysWithoutAgreement: number;
  maxDays: number;
}

/** PLANNING DEFAULT, NOT VERIFIED: confirm with a qualified tax adviser before relying on it. */
export const MSME_RULES = new RuleSet([
  {
    code: 'accounting.msme.payment.IN',
    version: 1,
    effectiveFrom: '2006-10-02',
    verified: false,
    source:
      'Section 15 of the MSMED Act and section 43B(h) of the Income-tax Act, read from secondary guides',
    data: {
      classes: ['micro', 'small'],
      daysWithoutAgreement: 15,
      maxDays: 45,
    },
  } satisfies RuleFile<MsmeRuleData>,
]);

export const msmeRulesOn = (date: string) =>
  MSME_RULES.resolve<MsmeRuleData>('accounting.msme.payment.IN', date).data;
