import type { RuleFile } from '../../../../core/rules-runtime';

export interface UqcPackData {
  units: Array<{ code: string; name: string }>;
}

const u = (code: string, name: string) => ({ code, name });

/** The unit quantity codes of the Indian GST invoice. A planning default: an adviser verifies the list. */
export const UQC_IN: RuleFile<UqcPackData> = {
  code: 'accounting.uqc.in.sample',
  version: 1,
  effectiveFrom: '2017-07-01',
  verified: false,
  source: 'GST unit quantity codes as commonly published; not verified',
  data: {
    units: [
      u('BAG', 'Bags'),
      u('BAL', 'Bale'),
      u('BDL', 'Bundles'),
      u('BKL', 'Buckles'),
      u('BOU', 'Billions of units'),
      u('BOX', 'Box'),
      u('BTL', 'Bottles'),
      u('BUN', 'Bunches'),
      u('CAN', 'Cans'),
      u('CBM', 'Cubic meters'),
      u('CCM', 'Cubic centimeters'),
      u('CMS', 'Centimeters'),
      u('CTN', 'Cartons'),
      u('DOZ', 'Dozens'),
      u('DRM', 'Drums'),
      u('GGK', 'Great gross'),
      u('GMS', 'Grams'),
      u('GRS', 'Gross'),
      u('GYD', 'Gross yards'),
      u('KGS', 'Kilograms'),
      u('KLR', 'Kilolitre'),
      u('KME', 'Kilometre'),
      u('LTR', 'Litres'),
      u('MLT', 'Millilitre'),
      u('MTR', 'Meters'),
      u('MTS', 'Metric tons'),
      u('NOS', 'Numbers'),
      u('PAC', 'Packs'),
      u('PCS', 'Pieces'),
      u('PRS', 'Pairs'),
      u('QTL', 'Quintal'),
      u('ROL', 'Rolls'),
      u('SET', 'Sets'),
      u('SQF', 'Square feet'),
      u('SQM', 'Square meters'),
      u('SQY', 'Square yards'),
      u('TBS', 'Tablets'),
      u('TGM', 'Ten gross'),
      u('THD', 'Thousands'),
      u('TON', 'Tonnes'),
      u('TUB', 'Tubes'),
      u('UGS', 'US gallons'),
      u('UNT', 'Units'),
      u('YDS', 'Yards'),
      u('OTH', 'Others'),
    ],
  },
};
