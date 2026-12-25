import {
  DEFAULT_STEPS,
  matches,
  pickChain,
  stepsFor,
  type Chain,
} from './chain';

const step = (userId: string) => ({
  approver: { type: 'user' as const, userId },
});
const chain = (extra: Partial<Chain>): Chain => ({
  priority: 0,
  conditions: [],
  steps: [step('a')],
  ...extra,
});

describe('approval chains', () => {
  it('evaluates conditions and treats a missing value as no match', () => {
    expect(matches([{ field: 'days', op: 'gte', value: 3 }], { days: 3 })).toBe(
      true,
    );
    expect(matches([{ field: 'days', op: 'lte', value: 3 }], { days: 4 })).toBe(
      false,
    );
    expect(
      matches([{ field: 'branchId', op: 'in', value: ['x'] }], {
        branchId: 'x',
      }),
    ).toBe(true);
    expect(matches([{ field: 'branchId', op: 'eq', value: 'x' }], {})).toBe(
      false,
    );
  });

  it('prefers priority, then the more specific chain', () => {
    const general = chain({});
    const long = chain({
      conditions: [{ field: 'days', op: 'gte', value: 5 }],
    });
    const urgent = chain({ priority: 1 });
    expect(pickChain([general, long], { days: 6 })).toBe(long);
    expect(pickChain([general, long], { days: 1 })).toBe(general);
    expect(pickChain([general, long, urgent], { days: 6 })).toBe(urgent);
  });

  it('skips steps whose condition fails and never leaves none', () => {
    const c = chain({
      steps: [
        step('a'),
        { ...step('b'), when: [{ field: 'days', op: 'gte', value: 5 }] },
      ],
    });
    expect(stepsFor(c, { days: 2 })).toHaveLength(1);
    expect(stepsFor(c, { days: 5 })).toHaveLength(2);
    expect(stepsFor(undefined, {})).toEqual(DEFAULT_STEPS);
  });
});
