import { RuleSet, type RuleFile } from '../../../../core/rules-runtime';

export type Region = {
  /** The code kept on tax settings and party tax profiles, and the first characters of a tax id. */
  code: string;
  name: string;
  abbreviation: string;
  /** Other names people search by: local spellings, short codes. */
  aliases: string[];
};

export interface JurisdictionPackData {
  /** ISO 3166-1 alpha-2 country code. */
  country: string;
  countryName: string;
  /** What the sub-jurisdictions are called, for the picker label. */
  regionLabel: string;
  regions: Region[];
  /** The tax registration number, where its shape is known: its name and pattern. It starts with the region code. */
  taxId?: { name: string; pattern: string };
}

const r = (
  code: string,
  name: string,
  abbreviation: string,
  aliases: string[] = [],
): Region => ({ code, name, abbreviation, aliases });

/**
 * India's state and union territory codes as used on a goods and services tax registration number. A planning
 * default: the list changes when states merge or split, so an adviser verifies it, and a new version is a new file.
 */
export const IN_JURISDICTIONS: RuleFile<JurisdictionPackData> = {
  code: 'accounting.jurisdictions.in.sample',
  version: 1,
  effectiveFrom: '2017-07-01',
  verified: false,
  source: 'GST state code master as commonly published; not verified',
  data: {
    country: 'IN',
    countryName: 'India',
    regionLabel: 'State or union territory',
    taxId: {
      name: 'GSTIN',
      pattern: '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$',
    },
    regions: [
      r('01', 'Jammu and Kashmir', 'JK'),
      r('02', 'Himachal Pradesh', 'HP'),
      r('03', 'Punjab', 'PB'),
      r('04', 'Chandigarh', 'CH'),
      r('05', 'Uttarakhand', 'UK', ['UT']),
      r('06', 'Haryana', 'HR'),
      r('07', 'Delhi', 'DL'),
      r('08', 'Rajasthan', 'RJ'),
      r('09', 'Uttar Pradesh', 'UP'),
      r('10', 'Bihar', 'BR'),
      r('11', 'Sikkim', 'SK'),
      r('12', 'Arunachal Pradesh', 'AR'),
      r('13', 'Nagaland', 'NL'),
      r('14', 'Manipur', 'MN'),
      r('15', 'Mizoram', 'MZ'),
      r('16', 'Tripura', 'TR'),
      r('17', 'Meghalaya', 'ML'),
      r('18', 'Assam', 'AS'),
      r('19', 'West Bengal', 'WB', ['Paschimbanga', 'PBG']),
      r('20', 'Jharkhand', 'JH'),
      r('21', 'Odisha', 'OD', ['OR']),
      r('22', 'Chhattisgarh', 'CG', ['CT']),
      r('23', 'Madhya Pradesh', 'MP'),
      r('24', 'Gujarat', 'GJ'),
      r('26', 'Dadra and Nagar Haveli and Daman and Diu', 'DD', ['DH', 'DN']),
      r('27', 'Maharashtra', 'MH'),
      r('29', 'Karnataka', 'KA'),
      r('30', 'Goa', 'GA'),
      r('31', 'Lakshadweep', 'LD'),
      r('32', 'Kerala', 'KL'),
      r('33', 'Tamil Nadu', 'TN'),
      r('34', 'Puducherry', 'PY'),
      r('35', 'Andaman and Nicobar Islands', 'AN'),
      r('36', 'Telangana', 'TS', ['TG']),
      r('37', 'Andhra Pradesh', 'AP'),
      r('38', 'Ladakh', 'LA'),
      r('97', 'Other Territory', 'OT'),
      r('99', 'Centre Jurisdiction', 'CJ'),
    ],
  },
};

/** One pack per country. Adding a country is adding a file here, never code elsewhere. */
export const JURISDICTION_PACKS: RuleFile<JurisdictionPackData>[] = [
  IN_JURISDICTIONS,
];

export const jurisdictionPack = (
  country: string,
): RuleFile<JurisdictionPackData> | undefined =>
  JURISDICTION_PACKS.find((p) => p.data.country === country);

export const JURISDICTION_RULE_SET = new RuleSet(JURISDICTION_PACKS);
