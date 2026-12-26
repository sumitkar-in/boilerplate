import { scheduleEntries } from './schedule';
import { mergeColumns, sumRows } from './statement-rows';
import type { StmtNode } from './statements';

const node = (
  id: string,
  amount: bigint,
  children: StmtNode[] = [],
): StmtNode => ({
  id,
  name: id,
  amount,
  ledgers: amount ? [{ id: `${id}-l`, code: id, name: id, amount }] : [],
  children,
});

describe('schedule presentation', () => {
  const tree = [
    node('current', 0n, [node('cash', 10n), node('bank', 20n)]),
    node('stock', 5n),
  ];

  it('puts a child on its parent schedule line and otherwise on its own name', () => {
    const lines = scheduleEntries(
      'assets',
      tree,
      new Map([['current', 'Cash and equivalents']]),
    );
    const rows = mergeColumns(
      [lines, scheduleEntries('assets', [node('stock', 7n)], new Map())],
      'assets',
    );
    expect(rows).toEqual([
      {
        kind: 'line',
        key: undefined,
        name: 'Cash and equivalents',
        amounts: [30n, 0n],
      },
      { kind: 'line', key: undefined, name: 'stock', amounts: [5n, 7n] },
    ]);
    expect(sumRows(rows, 2)).toEqual([35n, 7n]);
  });
});
