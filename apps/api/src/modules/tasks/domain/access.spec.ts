import { accessLevel, allows } from './access';

const member = { userId: 'u', role: 'member' };

describe('task project access', () => {
  it('leaves open projects to the tenant permissions', () => {
    expect(accessLevel('open', undefined, member)).toBe('manage');
  });

  it('keeps a private project to its members, owners and admins', () => {
    expect(accessLevel('private', undefined, member)).toBe('none');
    expect(accessLevel('private', 'viewer', member)).toBe('view');
    expect(accessLevel('private', 'member', member)).toBe('edit');
    expect(
      accessLevel('private', undefined, { ...member, role: 'admin' }),
    ).toBe('manage');
  });

  it('orders the levels', () => {
    expect(allows('edit', 'view')).toBe(true);
    expect(allows('view', 'edit')).toBe(false);
    expect(allows('none', 'view')).toBe(false);
  });
});
