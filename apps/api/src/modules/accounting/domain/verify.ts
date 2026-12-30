/**
 * The invariants of the books, checked every night over what is stored (MONEY.md M18). The database already
 * refuses to write most of these; this is the backstop that would notice if something got round it.
 */
export type VerifyCheck =
  | 'trial-balance'
  | 'voucher'
  | 'bill'
  | 'allocation'
  | 'tax'
  | 'control-account';

export interface Finding {
  check: VerifyCheck;
  /** The records at fault. Ids and keys only: findings are logged and audited, amounts never are. */
  ids: string[];
}

export interface VerifyGroup {
  id: string;
  parentId: string | null;
}

export interface LedgerBalance {
  ledgerId: string;
  groupId: string;
  /** Debit minus credit. */
  net: bigint;
}

/** One side of the sub-ledger: the control group and the ledgers parties own on that side. */
export interface Control {
  kind: string;
  groupId: string;
  partyLedgerIds: ReadonlySet<string>;
}

const under = (
  groupId: string,
  rootId: string,
  groups: ReadonlyMap<string, VerifyGroup>,
): boolean => {
  const seen = new Set<string>();
  let cursor = groups.get(groupId);
  while (cursor && !seen.has(cursor.id)) {
    if (cursor.id === rootId) return true;
    seen.add(cursor.id);
    cursor = cursor.parentId ? groups.get(cursor.parentId) : undefined;
  }
  return false;
};

/**
 * A control account (the group and everything under it) must equal the sum of the party sub-ledgers. A
 * difference is a posting on a ledger in the group that belongs to no party, or a party ledger moved out of it.
 */
export function controlMismatches(
  controls: readonly Control[],
  groups: readonly VerifyGroup[],
  balances: readonly LedgerBalance[],
): Finding[] {
  const byId = new Map(groups.map((g) => [g.id, g]));
  return controls.flatMap((control) => {
    let group = 0n;
    let parties = 0n;
    const astray: string[] = [];
    for (const b of balances) {
      const inGroup = under(b.groupId, control.groupId, byId);
      const isParty = control.partyLedgerIds.has(b.ledgerId);
      if (inGroup) group += b.net;
      if (isParty) parties += b.net;
      if (inGroup !== isParty && b.net !== 0n) astray.push(b.ledgerId);
    }
    return group === parties
      ? []
      : [{ check: 'control-account' as const, ids: [control.kind, ...astray] }];
  });
}
