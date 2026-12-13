import type { DraftLine } from './voucher';

export class BankRuleError extends Error {}

/** The source a bank account's opening voucher is stamped with. */
export const BANK_OPENING_SOURCE = 'accounting.bank-opening';

export const BANK_CODE_MAX = 40;
export const IFSC_PATTERN = /^[A-Z]{4}0[A-Z0-9]{6}$/;
export const LAST4_PATTERN = /^[0-9]{4}$/;

export function bankLedgerCode(template: string, code: string): string {
  return template.replace('{code}', code);
}

export interface BankBranchRule {
  name: string;
  isActive: boolean;
  /** Empty means every branch. */
  branchIds: readonly string[];
}

/** A voucher may touch a bank ledger only while the account is active and its branch is allowed. */
export function assertBankUsable(
  account: BankBranchRule,
  branchId: string | undefined,
): void {
  if (!account.isActive) {
    throw new BankRuleError(`Bank account "${account.name}" is inactive`);
  }
  if (
    account.branchIds.length &&
    (!branchId || !account.branchIds.includes(branchId))
  ) {
    throw new BankRuleError(
      `This branch may not use bank account "${account.name}"`,
    );
  }
}

/** The balance at the start of the books: a debit is money in the bank, a credit is an overdraft. */
export function bankOpeningLines(a: {
  bankLedgerId: string;
  openingLedgerId: string;
  side: 'debit' | 'credit';
  minor: bigint;
}): DraftLine[] {
  if (a.minor <= 0n) throw new BankRuleError('The amount must be positive');
  return [
    { ledgerId: a.bankLedgerId, side: a.side, minor: a.minor },
    {
      ledgerId: a.openingLedgerId,
      side: a.side === 'debit' ? 'credit' : 'debit',
      minor: a.minor,
    },
  ];
}
