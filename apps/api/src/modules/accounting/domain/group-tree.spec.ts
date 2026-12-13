import { CHART_PRESET } from '../rules/presets/chart-default';

const GROUP_TREE_TEMPLATE = {
  ...CHART_PRESET.data,
  verified: CHART_PRESET.verified,
};
import { ACCOUNT_NATURES } from '@boilerplate/contracts';
import {
  ChartRuleError,
  assertNatureMatches,
  wouldCreateCycle,
} from './group-tree';

describe('wouldCreateCycle', () => {
  const parents = new Map<string, string | null>([
    ['a', null],
    ['b', 'a'],
    ['c', 'b'],
  ]);

  it('allows a root and an unrelated parent', () => {
    expect(wouldCreateCycle('c', null, parents)).toBe(false);
    expect(wouldCreateCycle('c', 'a', parents)).toBe(false);
  });

  it('rejects self and descendant parents', () => {
    expect(wouldCreateCycle('a', 'a', parents)).toBe(true);
    expect(wouldCreateCycle('a', 'c', parents)).toBe(true);
    expect(wouldCreateCycle('b', 'c', parents)).toBe(true);
  });

  it('refuses a pre-existing loop instead of spinning', () => {
    const loop = new Map<string, string | null>([
      ['x', 'y'],
      ['y', 'x'],
    ]);
    expect(wouldCreateCycle('z', 'x', loop)).toBe(true);
  });
});

describe('assertNatureMatches', () => {
  it('accepts equal natures and rejects different ones', () => {
    expect(() => assertNatureMatches('asset', 'asset', 'ledger')).not.toThrow();
    expect(() => assertNatureMatches('asset', 'income', 'group')).toThrow(
      ChartRuleError,
    );
  });
});

describe('group-tree template', () => {
  const groups = new Map(GROUP_TREE_TEMPLATE.groups.map((g) => [g.code, g]));

  it('has unique codes, valid natures and parents listed before children', () => {
    expect(groups.size).toBe(GROUP_TREE_TEMPLATE.groups.length);
    const seen = new Set<string>();
    for (const g of GROUP_TREE_TEMPLATE.groups) {
      expect(ACCOUNT_NATURES).toContain(g.nature);
      if (g.parent) {
        expect(seen.has(g.parent)).toBe(true);
        expect(groups.get(g.parent)?.nature).toBe(g.nature);
      }
      seen.add(g.code);
    }
  });

  it('puts every system ledger in a group of the same nature, with unique codes', () => {
    const codes = new Set<string>();
    for (const l of GROUP_TREE_TEMPLATE.ledgers) {
      expect(groups.get(l.group)?.nature).toBe(l.nature);
      expect(codes.has(l.code)).toBe(false);
      codes.add(l.code);
    }
  });

  it('is flagged unverified until an adviser signs off', () => {
    expect(GROUP_TREE_TEMPLATE.verified).toBe(false);
  });
});

import { buildChartTree } from './group-tree';

describe('buildChartTree', () => {
  it('nests groups and ledgers and sorts siblings by name', () => {
    const tree = buildChartTree(
      [
        { id: 'g2', name: 'Bank', nature: 'asset', parentId: 'g1' },
        { id: 'g1', name: 'Current Assets', nature: 'asset', parentId: null },
        { id: 'g0', name: 'Capital', nature: 'equity', parentId: null },
        { id: 'g3', name: 'Cash', nature: 'asset', parentId: 'g1' },
      ],
      [
        {
          id: 'l1',
          name: 'HDFC',
          code: 'B1',
          nature: 'asset',
          groupId: 'g2',
          isContra: false,
          isSystem: false,
        },
      ],
    );
    expect(tree.map((n) => n.name)).toEqual(['Capital', 'Current Assets']);
    expect(tree[1].children.map((n) => n.name)).toEqual(['Bank', 'Cash']);
    expect(tree[1].children[0].ledgers[0].code).toBe('B1');
  });

  it('treats a group whose parent is missing as a root rather than dropping it', () => {
    const tree = buildChartTree(
      [{ id: 'g1', name: 'Orphan', nature: 'asset', parentId: 'gone' }],
      [],
    );
    expect(tree.map((n) => n.name)).toEqual(['Orphan']);
  });
});
