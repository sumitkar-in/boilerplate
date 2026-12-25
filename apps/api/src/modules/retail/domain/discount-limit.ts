const FULL_BP = 10_000n;

/** A price as entered on a bill, from a price that may be quoted the other way round on tax. */
export function onBillBasis(
  minor: bigint,
  quotedInclusive: boolean,
  billInclusive: boolean,
  rateBp: number,
): bigint {
  if (quotedInclusive === billInclusive || rateBp <= 0) return minor;
  const gross = FULL_BP + BigInt(rateBp);
  return billInclusive
    ? (minor * gross) / FULL_BP
    : (minor * FULL_BP + gross / 2n) / gross;
}

/**
 * How much a bill takes off the standard prices, in basis points, rounded up. A line sold above its price
 * makes no room for a discount on another.
 */
export function discountBp(
  lines: ReadonlyArray<{ list: bigint; net: bigint }>,
  billDiscount: bigint,
): number {
  let list = 0n;
  let off = billDiscount;
  for (const l of lines) {
    list += l.list;
    if (l.list > l.net) off += l.list - l.net;
  }
  if (list === 0n || off <= 0n) return 0;
  const bp = (off * FULL_BP + list - 1n) / list;
  return Number(bp > FULL_BP ? FULL_BP : bp);
}
