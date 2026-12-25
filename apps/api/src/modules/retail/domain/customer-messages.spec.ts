import { splitDues, type OpenBill } from './customer-messages';

const bill = (id: string, dueDate: string | null): OpenBill => ({
  id,
  partyId: 'p',
  billNo: id,
  dueDate,
  currency: 'INR',
  outstandingMinor: '100',
});

describe('splitDues', () => {
  const bills = [
    bill('old', '2026-12-01'),
    bill('today', '2026-12-10'),
    bill('soon', '2026-12-13'),
    bill('later', '2026-12-20'),
    bill('never', null),
  ];

  it('alerts from today to the set number of days, and groups the overdue', () => {
    const { due, overdue } = splitDues(bills, '2026-12-10', 3);
    expect(due.map((b) => b.id)).toEqual(['today', 'soon']);
    expect(overdue.get('p')!.map((b) => b.id)).toEqual(['old']);
  });

  it('alerts nothing when alerts are off', () => {
    expect(splitDues(bills, '2026-12-10', null).due).toEqual([]);
  });
});
