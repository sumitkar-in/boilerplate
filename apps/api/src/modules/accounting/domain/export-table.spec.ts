import { tableRows } from './export-table';

describe('export tables', () => {
  it('writes money from minor units without floats', () => {
    expect(
      tableRows({
        title: 't',
        columns: [
          { key: 'name', header: 'Name' },
          { key: 'amount', header: 'Amount', money: true },
        ],
        rows: [
          {
            name: 'a',
            amount: {
              money: { minor: '900719925474099312', currency: 'INR' },
            },
          },
          { name: null, amount: { money: { minor: '-5', currency: 'INR' } } },
        ],
      }),
    ).toEqual([
      ['Name', 'Amount'],
      ['a', '9007199254740993.12'],
      ['', '-0.05'],
    ]);
  });
});
