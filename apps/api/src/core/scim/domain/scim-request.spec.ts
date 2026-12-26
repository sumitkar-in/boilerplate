import {
  parseFilter,
  parseGroupPatch,
  parsePage,
  parseUserPatch,
  ScimInputError,
} from './scim-request';

describe('SCIM requests', () => {
  it('reads both common ways of switching a person off', () => {
    expect(
      parseUserPatch({
        Operations: [{ op: 'Replace', path: 'active', value: 'False' }],
      }).active,
    ).toBe(false);
    expect(
      parseUserPatch({
        Operations: [{ op: 'replace', value: { active: false } }],
      }).active,
    ).toBe(false);
  });

  it('refuses a filter it cannot apply', () => {
    expect(parseFilter('userName EQ "a@b.test"', ['userName'])).toEqual({
      attribute: 'userName',
      value: 'a@b.test',
    });
    for (const filter of ['userName co "a"', 'title eq "x"', 'x'])
      expect(() => parseFilter(filter, ['userName'])).toThrow(ScimInputError);
  });

  it('reads member changes in each shape', () => {
    expect(
      parseGroupPatch({
        Operations: [
          { op: 'Add', path: 'members', value: [{ value: 'a' }] },
          { op: 'remove', path: 'members[value eq "b"]' },
          { op: 'remove', path: 'members', value: [{ value: 'c' }] },
        ],
      }),
    ).toEqual({ add: ['a'], remove: ['b', 'c'] });
    expect(
      parseGroupPatch({ Operations: [{ op: 'remove', path: 'members' }] })
        .members,
    ).toEqual([]);
  });

  it('keeps a page inside its bounds', () => {
    expect(parsePage({ startIndex: '0', count: '999' }, 200)).toEqual({
      startIndex: 1,
      count: 200,
    });
  });
});
