import { inScope, resolveScope } from './branch-access';

describe('resolveScope', () => {
  it('is unrestricted with no assignments', () => {
    expect(resolveScope(false, [])).toBeNull();
  });
  it('is limited to the assigned branches, without duplicates', () => {
    expect(resolveScope(false, ['a', 'b', 'a'])).toEqual(['a', 'b']);
  });
  it('is unrestricted for a user holding the bypass permission, whatever they are assigned', () => {
    expect(resolveScope(true, ['a'])).toBeNull();
  });
});

describe('inScope', () => {
  it('lets an unrestricted user see everything, including vouchers without a branch', () => {
    expect(inScope(null, 'a')).toBe(true);
    expect(inScope(null, null)).toBe(true);
  });
  it('lets a restricted user see only their branches', () => {
    expect(inScope(['a', 'b'], 'a')).toBe(true);
    expect(inScope(['a', 'b'], 'c')).toBe(false);
  });
  it('hides vouchers without a branch from a restricted user', () => {
    expect(inScope(['a'], null)).toBe(false);
    expect(inScope(['a'], undefined)).toBe(false);
  });
});
