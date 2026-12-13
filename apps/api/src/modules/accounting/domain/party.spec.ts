import {
  PartyRuleError,
  assertPartyCode,
  ledgerName,
  ledgersFor,
  assertCodeTemplate,
  partyLedgerCode,
} from './party';

describe('party rules', () => {
  it('accepts sensible codes and rejects the rest', () => {
    for (const ok of ['C001', 'acme-ltd', 'a.b_c', 'X'.repeat(40)]) {
      expect(() => assertPartyCode(ok)).not.toThrow();
    }
    for (const bad of ['', '-lead', ' sp ace', 'a/b', 'X'.repeat(41), 'ünï']) {
      expect(() => assertPartyCode(bad)).toThrow(PartyRuleError);
    }
  });

  it('maps kind to the ledgers a party owns', () => {
    expect(ledgersFor('customer')).toEqual({
      receivable: true,
      payable: false,
    });
    expect(ledgersFor('vendor')).toEqual({ receivable: false, payable: true });
    expect(ledgersFor('both')).toEqual({ receivable: true, payable: true });
  });

  it('builds the ledger code from the control template', () => {
    expect(partyLedgerCode('R-{code}', 'C001')).toBe('R-C001');
    expect(partyLedgerCode('{code}-AR', 'C001')).toBe('C001-AR');
  });

  it('accepts only templates that hold {code} once and fit the ledger code column', () => {
    expect(() => assertCodeTemplate('R-{code}')).not.toThrow();
    expect(() => assertCodeTemplate('R-')).toThrow(PartyRuleError);
    expect(() => assertCodeTemplate('{code}{code}')).toThrow(PartyRuleError);
    expect(() => assertCodeTemplate('R {code}')).toThrow(PartyRuleError);
    expect(() => assertCodeTemplate('X'.repeat(30) + '{code}')).toThrow(
      PartyRuleError,
    );
    expect(() => assertCodeTemplate('X'.repeat(24) + '{code}')).not.toThrow();
  });

  it('trims the ledger name', () => {
    expect(ledgerName('  Acme Ltd ')).toBe('Acme Ltd');
  });
});
