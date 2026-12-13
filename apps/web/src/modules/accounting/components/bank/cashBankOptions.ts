import type { BankAccount } from "../../api/bankAccounts";
import type { LedgerOption } from "../../api/documents";

/**
 * The cash or bank choices of a payment, receipt or contra voucher: the bank accounts this branch may use first,
 * then the other asset ledgers. The server enforces the same branch rule.
 */
export function cashBankOptions(
  ledgers: LedgerOption[],
  accounts: BankAccount[],
  branchId: string,
) {
  const banks = accounts.filter(
    (a) =>
      a.isActive &&
      (a.branchIds.length === 0 || a.branchIds.includes(branchId)),
  );
  const bankLedgers = new Set(accounts.map((a) => a.ledgerId));
  return [
    ...banks.map((a) => ({
      value: a.ledgerId,
      label: `${a.name}, ${a.bankName} ••${a.accountLast4}`,
    })),
    ...ledgers
      .filter((l) => l.nature === "asset" && !bankLedgers.has(l.id))
      .map((l) => ({ value: l.id, label: `${l.code} ${l.name}` })),
  ];
}
