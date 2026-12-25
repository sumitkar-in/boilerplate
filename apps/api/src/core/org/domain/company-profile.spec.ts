import {
  CompanyProfileError,
  validateProfile,
  type ProfileInput,
} from './company-profile';

const base: ProfileInput = {
  companyType: 'private_limited',
  panNumber: 'ABCDE1234F',
  cinApplicable: false,
  cinNumber: null,
  tdsApplicable: false,
  tdsNumber: null,
  gstRegistered: false,
  gstNumber: null,
  gstRegistrationDate: null,
  gstStateCode: '29',
  pinCode: '560001',
  formationDate: '2020-04-01',
  today: '2026-12-13',
};
const run = (over: Partial<ProfileInput>) => () =>
  validateProfile({ ...base, ...over });

describe('company profile rules', () => {
  it('accepts a profile with nothing registered', () => {
    expect(run({})).not.toThrow();
  });

  it('checks the shape of the PAN, PIN and formation date', () => {
    expect(run({ panNumber: 'abcde1234f' })).toThrow(CompanyProfileError);
    expect(run({ pinCode: '56001' })).toThrow(/6 digits/);
    expect(run({ pinCode: '060001' })).toThrow(/6 digits/);
    expect(run({ formationDate: '2027-01-01' })).toThrow(/future/);
  });

  it('needs a CIN when applicable, only for a registered company', () => {
    expect(run({ cinApplicable: true })).toThrow(/Enter the CIN/);
    expect(
      run({ cinApplicable: true, cinNumber: 'U12345KA2020PTC123456' }),
    ).not.toThrow();
    expect(
      run({
        cinApplicable: true,
        cinNumber: 'U12345KA2020PTC123456',
        companyType: 'proprietorship',
      }),
    ).toThrow(/registered company/);
    expect(run({ cinNumber: 'U12345KA2020PTC123456' })).toThrow(/Turn on/);
  });

  it('needs a TAN when TDS applies', () => {
    expect(run({ tdsApplicable: true })).toThrow(/TAN/);
    expect(run({ tdsApplicable: true, tdsNumber: 'BLRA12345B' })).not.toThrow();
    expect(run({ tdsApplicable: true, tdsNumber: 'BLRA1234B' })).toThrow(
      /right form/,
    );
  });

  it('ties the GST number to the state code, the PAN and a date', () => {
    const gst = {
      gstRegistered: true,
      gstNumber: '29ABCDE1234F1ZW',
      gstRegistrationDate: '2021-07-01',
    };
    expect(run(gst)).not.toThrow();
    expect(run({ ...gst, gstStateCode: '27' })).toThrow(/state code/);
    expect(run({ ...gst, panNumber: 'ZZZZZ9999Z' })).toThrow(/contain the PAN/);
    expect(run({ ...gst, gstRegistrationDate: null })).toThrow(/date/);
    expect(run({ ...gst, gstRegistrationDate: '2027-01-01' })).toThrow(
      /future/,
    );
    expect(run({ ...gst, gstNumber: '29ABCDE1234F1' })).toThrow(/right form/);
    expect(run({ gstNumber: '29ABCDE1234F1ZW' })).toThrow(/Turn on/);
  });
});
