import { breakdown } from './breakdown';

const slip = (departmentId: string | null, net: string) => ({
  inputs: departmentId ? { departmentId } : null,
  grossMinor: net,
  deductionsMinor: '0',
  netMinor: net,
  employerMinor: '1',
});

describe('payroll breakdown', () => {
  it('totals each group and keeps people with none together', () => {
    const rows = breakdown(
      [slip('a', '100'), slip(null, '7'), slip('a', '50')],
      'departmentId',
    );
    expect(rows).toEqual([
      expect.objectContaining({ id: 'a', people: 2, netMinor: '150' }),
      expect.objectContaining({ id: null, people: 1, netMinor: '7' }),
    ]);
  });
});
