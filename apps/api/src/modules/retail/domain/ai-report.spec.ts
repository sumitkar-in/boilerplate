import { onlyKnownNumbers, periodRange, readQuery } from './ai-report';

const groups = { sales: ['day', 'month', 'product'], tax: ['rate'] };

describe('a question turned into a report', () => {
  it('keeps only groupings the report has', () => {
    expect(
      readQuery(
        '{"kind":"sales","groupBy":["month","rate","month","day"],"from":"2026-01-01","to":"2026-02-01"}',
        groups,
        3,
        '2026-03-05',
      ),
    ).toEqual({
      kind: 'sales',
      groupBy: 'month,day',
      from: '2026-01-01',
      to: '2026-02-01',
    });
  });

  it('refuses answers that are not a query', () => {
    for (const text of [
      'sales by month',
      'null',
      '{"kind":"salaries","from":"a","to":"b"}',
      '{"kind":"toString","from":"a","to":"b"}',
      '{"kind":"sales","from":1,"to":"b"}',
    ])
      expect(readQuery(text, groups, 3, '2026-03-05')).toBeNull();
  });

  it('works out named periods itself, across year ends', () => {
    expect(periodRange('last_month', '2026-01-15')).toEqual({
      from: '2025-12-01',
      to: '2025-12-31',
    });
    expect(periodRange('last_30_days', '2026-03-01')).toEqual({
      from: '2026-01-31',
      to: '2026-03-01',
    });
    expect(periodRange('custom', '2026-03-01')).toBeNull();
    expect(
      readQuery(
        '{"kind":"sales","period":"this_year","from":"junk","to":"junk"}',
        groups,
        3,
        '2026-03-05',
      ),
    ).toEqual({ kind: 'sales', from: '2026-01-01', to: '2026-03-05' });
  });

  it('accepts wording only with numbers from the facts', () => {
    const facts = 'Net sales 1200.50 this period, 1000.00 before. 12 bills.';
    expect(onlyKnownNumbers('Sales rose to 1,200.5 from 1000.', facts)).toBe(
      true,
    );
    expect(onlyKnownNumbers('Sales rose by 20 percent.', facts)).toBe(false);
  });
});
