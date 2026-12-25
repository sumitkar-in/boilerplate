import { group, periodKey } from './report';
import { majorText } from './format';
import { xlsx } from './xlsx';
import { toCsv } from '../../../core/common/csv';

describe('reports', () => {
  it('starts weeks on Monday, across a year end', () => {
    expect(periodKey('2026-12-27', 'week')).toBe('2026-12-21');
    expect(periodKey('2027-01-01', 'week')).toBe('2026-12-28');
    expect(periodKey('2026-12-27', 'month')).toBe('2026-12');
  });

  it('counts a bill once and nets a return off', () => {
    const line = {
      key: 'a',
      doc: 'b1',
      quantity: 1n,
      net: 100n,
      tax: 18n,
      cost: 60n,
    };
    const [g] = group([
      line,
      line,
      { ...line, doc: '', quantity: -1n, net: -100n, tax: -18n, cost: -60n },
    ]);
    expect(g).toMatchObject({
      documents: 1,
      quantity: 1n,
      net: 100n,
      tax: 18n,
      cost: 60n,
    });
  });

  it("writes money in the currency's own places", () => {
    expect(majorText('-5', 'INR')).toBe('-0.05');
    expect(majorText('1234', 'JPY')).toBe('1234');
  });

  it('writes a workbook whose text cannot become a formula or markup', () => {
    const book = xlsx([['=1+1 <b>', { number: '12.50' }]]);
    expect(book.subarray(0, 2).toString()).toBe('PK');
    const text = book.toString();
    expect(text).toContain(
      't="inlineStr"><is><t xml:space="preserve">=1+1 &lt;b&gt;',
    );
    expect(text).toContain('<v>12.50</v>');
    expect(text).not.toContain('<f>');
  });

  it('keeps negative amounts as numbers in CSV but not formulas', () => {
    expect(toCsv([['-12.50', '-1+2', '=A1']])).toBe("-12.50,'-1+2,'=A1");
  });
});
