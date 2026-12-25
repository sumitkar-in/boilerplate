import { ledgerRefusal, type LedgerControls } from './ledger-rules';

const ledger = (over: Partial<LedgerControls> = {}): LedgerControls => ({
  id: 'a',
  name: 'Rent',
  isActive: true,
  requiresCostCentre: false,
  requiresBranch: false,
  ...over,
});

describe('ledgerRefusal', () => {
  const lines = [{ ledgerId: 'a' }];

  it('accepts a ledger with no controls', () => {
    expect(ledgerRefusal([ledger()], lines, null)).toBeNull();
  });

  it('refuses an inactive ledger', () => {
    expect(ledgerRefusal([ledger({ isActive: false })], lines, 'b')).toMatch(
      'inactive',
    );
  });

  it('asks for a branch and for a cost centre on every line', () => {
    expect(
      ledgerRefusal([ledger({ requiresBranch: true })], lines, null),
    ).toMatch('branch');
    const needs = [ledger({ requiresCostCentre: true })];
    expect(ledgerRefusal(needs, lines, null)).toMatch('cost centre');
    expect(
      ledgerRefusal(needs, [{ ledgerId: 'a', costCentres: [{}] }], null),
    ).toBeNull();
  });
});
