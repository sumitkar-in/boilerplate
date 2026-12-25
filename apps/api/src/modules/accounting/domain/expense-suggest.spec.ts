import { fromHistory, pickedLedger } from './expense-suggest';

describe('suggesting an expense account', () => {
  const history = [
    { ledgerId: 'power', narration: 'Electricity bill November' },
    { ledgerId: 'rent', narration: 'Shop rent November' },
    { ledgerId: 'power', narration: 'Electricity bill October' },
  ];

  it('follows what was booked before', () => {
    expect(fromHistory('electricity bill for December', history)).toBe('power');
    expect(fromHistory('rent of the shop', history)).toBe('rent');
  });

  it('says nothing when nothing alike was booked', () => {
    expect(fromHistory('tea for the staff', history)).toBeNull();
    expect(fromHistory('', history)).toBeNull();
  });

  it('accepts only a ledger that exists', () => {
    const ledgers = [{ id: '1', name: 'Rent' }];
    expect(pickedLedger('{"account":"Rent"}', ledgers)).toBe('1');
    expect(pickedLedger('{"account":"Salaries"}', ledgers)).toBeNull();
    expect(pickedLedger('rent', ledgers)).toBeNull();
  });
});
