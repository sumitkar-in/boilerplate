import { countBy, monthEnds, monthlyHeadcount, orgRows } from './org-views';

const person = (id: string, managerId: string | null = null) => ({
  id,
  name: id,
  managerId,
});

describe('organisation views', () => {
  it('orders managers before reports and keeps orphans and cycles', () => {
    const rows = orgRows([
      person('boss'),
      person('a', 'boss'),
      person('a1', 'a'),
      person('orphan', 'gone'),
      person('x', 'y'),
      person('y', 'x'),
    ]);
    expect(rows.map((r) => `${r.id}:${r.depth}`)).toEqual([
      'boss:0',
      'a:1',
      'a1:2',
      'orphan:0',
      'x:0',
      'y:1',
    ]);
  });

  it('counts each month end, and nobody on the day they leave', () => {
    expect(monthEnds('2026-03-15', 3)).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-15',
    ]);
    const stints = [
      { joinedOn: '2025-01-01', leftOn: '2026-02-28' },
      { joinedOn: '2026-02-01', leftOn: null },
    ];
    expect(
      monthlyHeadcount(stints, '2026-03-15', 3).map((m) => m.count),
    ).toEqual([1, 1, 1]);
  });

  it('groups with the biggest first and blanks together', () => {
    const rows = [{ b: 'x' }, { b: 'x' }, { b: null }];
    expect(countBy(rows, (r) => r.b)).toEqual([
      { id: 'x', count: 2 },
      { id: '', count: 1 },
    ]);
  });
});
