import {
  LockRequestError,
  assertCanCancel,
  assertCanDecide,
  assertNotStale,
} from './lock-request';

const pending = { status: 'pending' as const, requestedBy: 'maker' };

describe('lock change request rules', () => {
  it('lets a second person decide', () => {
    expect(() =>
      assertCanDecide({ ...pending, actorId: 'checker' }),
    ).not.toThrow();
  });

  it('refuses the requester as their own approver', () => {
    expect(() => assertCanDecide({ ...pending, actorId: 'maker' })).toThrow(
      LockRequestError,
    );
  });

  it('lets only the requester cancel', () => {
    expect(() =>
      assertCanCancel({ ...pending, actorId: 'maker' }),
    ).not.toThrow();
    expect(() => assertCanCancel({ ...pending, actorId: 'checker' })).toThrow(
      /Only the requester/,
    );
  });

  it.each(['approved', 'rejected', 'cancelled'] as const)(
    'refuses a second decision on an %s request',
    (status) => {
      expect(() =>
        assertCanDecide({ status, requestedBy: 'maker', actorId: 'checker' }),
      ).toThrow(/already/);
    },
  );

  it('voids a through-date request when the date has moved', () => {
    expect(() => assertNotStale('2026-03-31', '2026-03-31')).not.toThrow();
    expect(() => assertNotStale(null, null)).not.toThrow();
    expect(() => assertNotStale(null, '2026-03-31')).toThrow(/changed/);
  });
});
