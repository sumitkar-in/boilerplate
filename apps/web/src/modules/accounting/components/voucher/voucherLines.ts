import type { EntryKind, VoucherLineInput } from "../../api/vouchers";

export type EntryRow = {
  key: number;
  ledgerId: string;
  amountMinor: string;
  narration?: string;
  costCentres?: Array<{ costCentreId: string; minor: string }>;
};
export type EntryState = {
  /** Journal: the debit rows. Payment and receipt: the "paid to" or "received from" rows. */
  items: EntryRow[];
  /** Journal only: the credit rows. */
  creditItems: EntryRow[];
  /** Payment: paid from. Receipt: received into. Contra: moved from. */
  account: string;
  /** Contra: moved to. */
  toAccount: string;
  /** Contra: the amount moved. */
  amount: string;
};

const amountOf = (v: string) => BigInt(v || "0");
const sum = (rows: EntryRow[]) =>
  rows.reduce((s, r) => s + amountOf(r.amountMinor), 0n);
const asLines = (
  rows: EntryRow[],
  side: VoucherLineInput["side"],
): VoucherLineInput[] =>
  rows.map((r) => ({
    ledgerId: r.ledgerId,
    side,
    minor: r.amountMinor,
    ...(r.narration?.trim() && { narration: r.narration.trim() }),
    ...(r.costCentres?.length && { costCentres: r.costCentres }),
  }));

/**
 * The balanced lines of a manual voucher. Payment and receipt take one balancing line on the cash or bank
 * account; contra moves one amount between two accounts; journal is exactly what was entered.
 */
export function buildLines(kind: EntryKind, s: EntryState): VoucherLineInput[] {
  switch (kind) {
    case "journal":
      return [
        ...asLines(s.items, "debit"),
        ...asLines(s.creditItems, "credit"),
      ];
    case "payment":
      return [
        ...asLines(s.items, "debit"),
        { ledgerId: s.account, side: "credit", minor: sum(s.items).toString() },
      ];
    case "receipt":
      return [
        ...asLines(s.items, "credit"),
        { ledgerId: s.account, side: "debit", minor: sum(s.items).toString() },
      ];
    case "contra":
      return [
        {
          ledgerId: s.toAccount,
          side: "debit",
          minor: amountOf(s.amount).toString(),
        },
        {
          ledgerId: s.account,
          side: "credit",
          minor: amountOf(s.amount).toString(),
        },
      ];
  }
}

/** What stops a voucher being posted, as a translation key, or null when it can be posted. */
export function problemWith(kind: EntryKind, s: EntryState): string | null {
  const rows = kind === "journal" ? [...s.items, ...s.creditItems] : s.items;
  if (
    kind !== "contra" &&
    (rows.length === 0 ||
      rows.some((r) => !r.ledgerId || amountOf(r.amountMinor) <= 0n))
  ) {
    return "accounting.entry.rowsRequired";
  }
  const split = rows.filter((r) => r.costCentres?.length);
  if (
    split.some(
      (r) =>
        r.costCentres!.some(
          (c) => !c.costCentreId || amountOf(c.minor) <= 0n,
        ) ||
        r.costCentres!.reduce((s, c) => s + amountOf(c.minor), 0n) !==
          amountOf(r.amountMinor),
    )
  )
    return "accounting.costCentres.mismatch";
  if (kind === "journal")
    return sum(s.items) === sum(s.creditItems)
      ? null
      : "accounting.entry.unbalanced";
  if (!s.account) return "accounting.entry.accountRequired";
  if (kind === "contra") {
    if (!s.toAccount || amountOf(s.amount) <= 0n)
      return "accounting.entry.contraRequired";
    if (s.toAccount === s.account) return "accounting.entry.sameAccount";
  }
  return null;
}

export const totalOf = sum;
