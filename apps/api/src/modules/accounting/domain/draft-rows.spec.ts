import { groupDraftRows } from './draft-rows';

const row = (line: number, raw: Record<string, string>) => ({ line, raw });

describe('groupDraftRows', () => {
  it('gathers lines by reference, whatever their case', () => {
    const { groups, errors } = groupDraftRows([
      row(2, { reference: 'A1', date: '2026-01-01', type: 'JV' }),
      row(3, { reference: 'a1', date: '2026-01-01', type: 'jv' }),
      row(4, { reference: 'A2', date: '2026-01-02', type: 'JV' }),
    ]);
    expect(groups.map((g) => g.rows.length)).toEqual([2, 1]);
    expect(errors).toEqual([]);
  });

  it('drops a voucher whose lines disagree and a line with no reference', () => {
    const { groups, errors } = groupDraftRows([
      row(2, { reference: 'A1', date: '2026-01-01' }),
      row(3, { reference: 'A1', date: '2026-01-02' }),
      row(4, {}),
    ]);
    expect(groups).toEqual([]);
    expect(errors.map((e) => e.line)).toEqual([4, 2]);
  });
});
