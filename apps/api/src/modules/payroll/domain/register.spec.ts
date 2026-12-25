import { registerRows } from './register';

describe('salary register', () => {
  it('has a column per component and zero where someone has none', () => {
    const slip = (code: string, lines: [string, string][]) => ({
      employeeCode: code,
      employeeName: code,
      payableDays: 30,
      unpaidDays: 0,
      grossMinor: '150',
      deductionsMinor: '0',
      netMinor: '150',
      employerMinor: '0',
      lines: lines.map(([componentCode, amountMinor]) => ({
        componentCode,
        amountMinor,
      })),
    });
    const [head, first, second] = registerRows(
      [
        slip('A', [
          ['BASIC', '100'],
          ['HRA', '50'],
        ]),
        slip('B', [['BASIC', '150']]),
      ],
      'INR',
    );
    expect(head.slice(4, 6)).toEqual(['BASIC', 'HRA']);
    expect(first.slice(4, 6)).toEqual(['1.00', '0.50']);
    expect(second.slice(4, 6)).toEqual(['1.50', '0.00']);
  });
});
