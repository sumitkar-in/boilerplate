import { dailyBalances } from './daily-book';

describe('daily cash book', () => {
  it('carries each closing to the next opening', () => {
    const rows = dailyBalances(100n, [
      { date: '2026-06-01', received: 50n, paid: 0n },
      { date: '2026-06-03', received: 0n, paid: 200n },
    ]);
    expect(rows.map((r) => [r.opening, r.closing])).toEqual([
      [100n, 150n],
      [150n, -50n],
    ]);
  });
});
