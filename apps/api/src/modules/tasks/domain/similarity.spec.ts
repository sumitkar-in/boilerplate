import { rankBySimilarity } from './similarity';
import { suggest, type Related } from './suggest';

const titles = (...names: string[]) => names.map((title) => ({ title }));

describe('task similarity', () => {
  it('finds rewordings and typos and leaves other work out', () => {
    const found = rankBySimilarity(
      'Login page is broken',
      titles('Broken login page', 'Login pgae broken', 'Quarterly tax return'),
      0.7,
    );
    expect(found.map((f) => f.item.title).sort()).toEqual([
      'Broken login page',
      'Login pgae broken',
    ]);
    expect(rankBySimilarity('  !! ', titles('x'), 0)).toEqual([]);
  });

  it('suggests only what enough related tasks agree on', () => {
    const task = (patch: Partial<Related>): Related => ({
      priority: 'high',
      assigneeId: 'ann',
      createdAt: new Date('2026-01-01'),
      completedAt: new Date('2026-01-04'),
      ...patch,
    });
    const today = new Date('2026-03-01');
    expect(suggest([task({}), task({ assigneeId: null })], today, 2)).toEqual({
      priority: 'high',
      assigneeId: undefined,
      dueDate: '2026-03-04',
      basedOn: 2,
    });
    expect(suggest([task({})], today, 2)).toEqual({ basedOn: 1 });
  });
});
