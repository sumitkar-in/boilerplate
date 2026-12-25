import { readBill } from './bill-scan';

const page = `ACME Traders
Invoice No: AT/77   Date: 2026-12-01
Blue  Pen   10   12.50   125.00
Total 1,125.00`;

describe('reading a bill', () => {
  const answer = (lines: object[], more: object = {}) =>
    JSON.stringify({
      supplier: 'ACME Traders',
      billNo: 'AT/77',
      date: '2026-12-01',
      lines,
      ...more,
    });

  it('keeps what the page shows', () => {
    expect(
      readBill(
        answer([
          { description: 'blue pen', quantity: '10', unitPrice: '12.50' },
        ]),
        page,
        50,
      ),
    ).toEqual({
      supplier: 'ACME Traders',
      billNo: 'AT/77',
      date: '2026-12-01',
      lines: [{ description: 'blue pen', quantity: '10', unitPrice: '12.5' }],
    });
  });

  it('drops what the model made up', () => {
    const read = readBill(
      answer(
        [
          { description: 'Blue Pen', quantity: '99', unitPrice: '12.50' },
          { description: 'Gold watch', quantity: '1', unitPrice: '1125' },
        ],
        { billNo: 'ZZ-1', date: 'first of December' },
      ),
      page,
      50,
    );
    expect(read).toMatchObject({ billNo: '', date: '' });
    expect(read?.lines).toEqual([
      { description: 'Blue Pen', quantity: '', unitPrice: '12.5' },
    ]);
  });

  it('is nothing when the answer is not a bill', () => {
    for (const bad of ['sorry', 'null', '{"supplier":"x"}'])
      expect(readBill(bad, page, 50)).toBeNull();
  });
});
