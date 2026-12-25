import { IN_JURISDICTIONS } from '../rules/presets/jurisdictions';
import { taxIdProblem } from './jurisdiction';

const pack = IN_JURISDICTIONS.data;

describe('taxIdProblem', () => {
  it('accepts a GSTIN of the chosen state', () => {
    expect(taxIdProblem(pack, '29', '29ABCDE1234F1ZW')).toBeNull();
  });
  it('refuses a wrong shape, a missing state and a state mismatch', () => {
    expect(taxIdProblem(pack, '29', 'ABC')).toMatch('not a valid GSTIN');
    expect(taxIdProblem(pack, null, '29ABCDE1234F1ZW')).toMatch('Choose');
    expect(taxIdProblem(pack, '27', '29ABCDE1234F1ZW')).toMatch('code 27');
  });
  it('checks nothing without a pack', () => {
    expect(taxIdProblem(undefined, null, 'anything')).toBeNull();
  });
});
