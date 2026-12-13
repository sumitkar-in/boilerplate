import { checkStatement, parseStatement } from './bank-statement';

const header = ['Date', 'Description', 'Reference', 'Withdrawal', 'Deposit'];
const parse = (...rows: string[][]) =>
  parseStatement([header, ...rows], 'INR', 10);

describe('bank statement', () => {
  it('reads deposits as positive and withdrawals as negative', () => {
    const rows = parse(
      ['2026-06-01', 'Sale', 'N1', '', '1,23,456.50'],
      ['2026-06-02', 'Charges', '', '59', ''],
    );
    expect(rows.map((r) => r.amount)).toEqual([12345650n, -5900n]);
  });

  it('refuses bad dates, amounts and rows with both or neither side', () => {
    expect(() => parse(['01/06/2026', '', '', '1', ''])).toThrow(/YYYY-MM-DD/);
    expect(() => parse(['2026-06-01', '', '', '12abc', ''])).toThrow(/amount/);
    expect(() => parse(['2026-06-01', '', '', '1.234', ''])).toThrow(/amount/);
    expect(() => parse(['2026-06-01', '', '', '-5', ''])).toThrow(/amount/);
    expect(() => parse(['2026-06-01', '', '', '1', '1'])).toThrow(/either/);
    expect(() => parse(['2026-06-01', '', '', '', ''])).toThrow(/either/);
  });

  it('must add up and continue from the previous statement', () => {
    const rows = parse(['2026-06-05', '', '', '', '1']);
    expect(checkStatement(rows, 100n, 200n, null)).toEqual({
      fromDate: '2026-06-05',
      toDate: '2026-06-05',
    });
    expect(() => checkStatement(rows, 100n, 100n, null)).toThrow(/add up/);
    expect(() =>
      checkStatement(rows, 100n, 200n, {
        toDate: '2026-06-05',
        closing: 100n,
      }),
    ).toThrow(/already has/);
    expect(() =>
      checkStatement(rows, 100n, 200n, { toDate: '2026-05-31', closing: 5n }),
    ).toThrow(/differs/);
  });
});
