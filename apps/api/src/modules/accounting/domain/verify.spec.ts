import { controlMismatches, type LedgerBalance } from './verify';

const groups = [
  { id: 'receivables', parentId: null },
  { id: 'overseas', parentId: 'receivables' },
  { id: 'cash', parentId: null },
];
const control = {
  kind: 'receivable',
  groupId: 'receivables',
  partyLedgerIds: new Set(['acme', 'globex']),
};
const balance = (
  ledgerId: string,
  groupId: string,
  net: bigint,
): LedgerBalance => ({ ledgerId, groupId, net });

describe('control account check', () => {
  const clean = [
    balance('acme', 'receivables', 100n),
    balance('globex', 'overseas', 50n),
    balance('till', 'cash', 900n),
  ];

  it('passes when the group holds only party ledgers, child groups included', () => {
    expect(controlMismatches([control], groups, clean)).toEqual([]);
  });

  it('names a ledger in the group that belongs to no party', () => {
    expect(
      controlMismatches([control], groups, [
        ...clean,
        balance('misc', 'overseas', 5n),
      ]),
    ).toEqual([{ check: 'control-account', ids: ['receivable', 'misc'] }]);
  });

  it('names a party ledger that was moved out of the group', () => {
    expect(
      controlMismatches([control], groups, [balance('acme', 'cash', 100n)]),
    ).toEqual([{ check: 'control-account', ids: ['receivable', 'acme'] }]);
  });
});
