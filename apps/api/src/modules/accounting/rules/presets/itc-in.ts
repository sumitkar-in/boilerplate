import { RuleSet, type RuleFile } from '../../../../core/rules-runtime';

export interface ItcRuleData {
  /** Credit is given back on a supplier's invoice still unpaid this many days after its date. */
  unpaidDays: number;
  /** The last day, after the year of the invoice ends, on which its credit can be taken. */
  claimUntil: { month: number; day: number };
  /** The month the tax year begins in. */
  yearStartMonth: number;
}

/** PLANNING DEFAULT, NOT VERIFIED: confirm with a qualified tax adviser before relying on it. */
export const ITC_RULES = new RuleSet([
  {
    code: 'accounting.itc.IN',
    version: 1,
    effectiveFrom: '2017-07-01',
    verified: false,
    source:
      'Second proviso to section 16(2) and section 16(4) of the CGST Act, read from secondary guides',
    data: {
      unpaidDays: 180,
      claimUntil: { month: 11, day: 30 },
      yearStartMonth: 4,
    },
  } satisfies RuleFile<ItcRuleData>,
]);

/** The credit rules of a country on a day, or null where none are known. */
export const itcRulesFor = (country: string | null | undefined, on: string) => {
  const code = `accounting.itc.${country ?? ''}`;
  const known = ITC_RULES.versions<ItcRuleData>(code);
  return known.some((v) => v.effectiveFrom <= on)
    ? ITC_RULES.resolve<ItcRuleData>(code, on).data
    : null;
};
