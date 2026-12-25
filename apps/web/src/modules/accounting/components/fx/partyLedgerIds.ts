import type { PartyOption } from "../../api/documents";

/** Ledgers that belong to a party: never an item or a cash ledger. */
export const partyLedgerIds = (parties: PartyOption[]) =>
  new Set(parties.flatMap((p) => [p.receivableLedgerId, p.payableLedgerId]));
