/** Pure rules for customer prices and loyalty points. */

export interface PriceRow {
  partyId: string | null;
  groupId: string | null;
  /** Absent or null: the price holds in every branch. */
  branchId?: string | null;
  priceMinor: bigint;
  validFrom: string;
}

export interface Buyer {
  partyId?: string;
  groupId?: string | null;
  branchId?: string;
}

/**
 * The customer's own price, else their group's, else the branch's. At each level a price for this branch beats
 * one for every branch; of equals, the latest that has started.
 */
export function pickPrice(
  rows: readonly PriceRow[],
  who: Buyer,
  date: string,
): bigint | null {
  const started = rows.filter(
    (r) => r.validFrom <= date && (!r.branchId || r.branchId === who.branchId),
  );
  const best = (mine: (r: PriceRow) => boolean) =>
    started
      .filter(mine)
      .sort(
        (a, b) =>
          Number(Boolean(b.branchId)) - Number(Boolean(a.branchId)) ||
          b.validFrom.localeCompare(a.validFrom),
      )[0];
  const row =
    (who.partyId ? best((r) => r.partyId === who.partyId) : undefined) ??
    (who.groupId ? best((r) => r.groupId === who.groupId) : undefined) ??
    best((r) => !r.partyId && !r.groupId);
  return row ? row.priceMinor : null;
}

export interface PointsEntry {
  kind: 'earn' | 'redeem' | 'reverse' | 'restore';
  points: number;
  billId: string;
  entryDate: string;
  expiresOn: string | null;
}

/**
 * Points usable on a date. Spending takes the points that expire soonest; taking back a bill's points takes them
 * from that bill first. Points already spent and then taken back leave the balance below nil.
 */
export function pointsBalance(
  entries: readonly PointsEntry[],
  date: string,
): number {
  const lots: Array<{ billId: string; left: number; until: string }> = [];
  let owed = 0;
  for (const e of entries) {
    if (e.points > 0) {
      const used = Math.min(owed, e.points);
      owed -= used;
      lots.push({
        billId: e.billId,
        left: e.points - used,
        until: e.expiresOn ?? '9999-12-31',
      });
      continue;
    }
    let need = -e.points;
    const order = [...lots].sort((a, b) => a.until.localeCompare(b.until));
    if (e.kind === 'reverse')
      order.sort(
        (a, b) => Number(b.billId === e.billId) - Number(a.billId === e.billId),
      );
    for (const lot of order) {
      // Lapsed points are gone: they cannot pay for anything later.
      if (e.kind === 'redeem' && lot.until < e.entryDate) continue;
      const take = Math.min(lot.left, need);
      lot.left -= take;
      need -= take;
    }
    owed += need;
  }
  return lots.reduce((s, l) => s + (l.until >= date ? l.left : 0), 0) - owed;
}

/** Whole points earned on a sale of this value. */
export const pointsEarned = (totalMinor: bigint, perMinor: bigint): number =>
  Number(totalMinor / perMinor);

/**
 * The part of a bill's points that this return takes with it. Worked from the running total, so returning a bill
 * in pieces adds up to exactly the whole.
 */
export function returnShare(
  points: number,
  billMinor: bigint,
  returnedBefore: bigint,
  returnedNow: bigint,
): number {
  if (billMinor <= 0n) return 0;
  const upTo = (v: bigint) => (BigInt(points) * v) / billMinor;
  return Number(upTo(returnedBefore + returnedNow) - upTo(returnedBefore));
}
