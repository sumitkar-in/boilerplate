import { firstRank, rankBetween } from './rank';
import {
  WorkflowTransitionError,
  allowedFrom,
  assertTransition,
  canTransition,
  defineWorkflow,
  isTerminal,
} from './index';

describe('rankBetween', () => {
  it('orders open-ended inserts', () => {
    const a = firstRank();
    const after = rankBetween(a, null);
    const before = rankBetween(null, a);
    expect(before < a && a < after).toBe(true);
  });
  it('handles adjacent digits and shared prefixes', () => {
    expect(rankBetween('1', '2') > '1' && rankBetween('1', '2') < '2').toBe(
      true,
    );
    expect(rankBetween('a', 'a1')).toBeDefined();
    const m = rankBetween('a', 'a1');
    expect(m > 'a' && m < 'a1').toBe(true);
    const n = rankBetween('0V', '1');
    expect(n > '0V' && n < '1').toBe(true);
  });
  it('rejects bad input', () => {
    expect(() => rankBetween('b', 'a')).toThrow();
    expect(() => rankBetween('a', 'a')).toThrow();
    expect(() => rankBetween('a0', null)).toThrow();
    expect(() => rankBetween('', null)).toThrow();
    expect(() => rankBetween('a!', null)).toThrow();
  });
  it('property: repeated random inserts stay strictly ordered (seeded)', () => {
    let seed = 42;
    const rnd = (n: number) => (
      (seed = (seed * 1103515245 + 12345) & 0x7fffffff),
      seed % n
    );
    const list: string[] = [firstRank()];
    for (let i = 0; i < 400; i++) {
      const at = rnd(list.length + 1);
      const prev = at === 0 ? null : list[at - 1];
      const next = at === list.length ? null : list[at];
      list.splice(at, 0, rankBetween(prev, next));
    }
    const sorted = [...list].sort();
    expect(list).toEqual(sorted);
    expect(new Set(list).size).toBe(list.length);
  });
});

describe('workflow', () => {
  const wf = defineWorkflow({
    initial: 'open',
    transitions: { open: ['won', 'lost'], won: [], lost: ['open'] },
  });
  it('checks transitions', () => {
    expect(canTransition(wf, 'open', 'won')).toBe(true);
    expect(canTransition(wf, 'won', 'open')).toBe(false);
    expect(allowedFrom(wf, 'lost')).toEqual(['open']);
    expect(isTerminal(wf, 'won')).toBe(true);
    expect(() => assertTransition(wf, 'won', 'open')).toThrow(
      WorkflowTransitionError,
    );
    expect(() => assertTransition(wf, 'open', 'lost')).not.toThrow();
  });
  it('validates the definition', () => {
    expect(() =>
      defineWorkflow({ initial: 'x' as 'a', transitions: { a: [] } }),
    ).toThrow();
    expect(() =>
      defineWorkflow({ initial: 'a', transitions: { a: ['b' as 'a'] } }),
    ).toThrow();
  });
});
