import { ecrLines } from './ecr';

const member = {
  uan: '100900000001',
  name: 'Asha #~# Rao',
  grossMinor: 3_000_050n,
  epfWageMinor: 1_500_000n,
  epsWageMinor: 1_500_000n,
  edliWageMinor: 1_500_000n,
  employeeMinor: 180_000n,
  pensionMinor: 125_000n,
  employerMinor: 55_000n,
  ncpDays: 1.5,
};

describe('ECR file', () => {
  it('writes eleven fields in whole rupees, with the separator kept out of names', () => {
    expect(ecrLines([member])).toBe(
      '100900000001#~#Asha   Rao#~#30001#~#15000#~#15000#~#15000#~#1800#~#1250#~#550#~#2#~#0',
    );
  });

  it('refuses a contribution with paise rather than rounding it', () => {
    expect(() => ecrLines([{ ...member, pensionMinor: 124_950n }])).toThrow(
      /whole rupees/,
    );
  });
});
