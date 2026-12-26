import { useTranslation } from "react-i18next";
import {
  Input,
  MoneyDisplay,
  MoneyInput,
  Select,
} from "@boilerplate/ui-common";
import type { LedgerOption } from "../../api/documents";
import type { EntryKind } from "../../api/vouchers";
import { cashBankOptions } from "../bank/cashBankOptions";
import { useBankAccounts } from "../bank/useBankAccounts";
import { BranchSelect } from "../branches/BranchSelect";
import { EntryItems } from "./EntryItems";
import type { useVoucherEntry } from "./useVoucherEntry";

type Props = {
  kind: EntryKind;
  f: ReturnType<typeof useVoucherEntry>;
  ledgers: LedgerOption[];
  currency: string;
};

/** The inputs that differ by voucher kind: the cash or bank account(s), the amount rows, and the totals. */
export function EntryFields({ kind, f, ledgers: usable, currency }: Props) {
  const { t } = useTranslation();
  const accounts = useBankAccounts();
  const cashBank = cashBankOptions(usable, accounts, f.branchId);
  const accountOptions = [
    { value: "", label: t("accounting.documents.selectLedger") },
    ...cashBank,
  ];
  const accountLabel = t(`accounting.entry.account.${kind}`);
  return (
    <>
      <div className="flex flex-wrap gap-4">
        <Input
          label={t("accounting.documents.date")}
          type="date"
          value={f.date}
          onChange={(e) => f.setDate(e.target.value)}
        />
        <Input
          label={t("accounting.entry.reference")}
          maxLength={64}
          value={f.reference}
          onChange={(e) => f.setReference(e.target.value)}
        />
        {(kind === "payment" || kind === "receipt") && (
          <>
            <Input
              label={t("accounting.entry.instrumentNo")}
              maxLength={32}
              value={f.instrumentNo}
              onChange={(e) => f.setInstrumentNo(e.target.value)}
            />
            <Input
              type="date"
              label={t("accounting.entry.instrumentDate")}
              value={f.instrumentDate}
              onChange={(e) => f.setInstrumentDate(e.target.value)}
            />
          </>
        )}
        <BranchSelect value={f.branchId} onChange={f.setBranchId} />
        {kind !== "journal" && (
          <Select
            label={accountLabel}
            value={f.state.account}
            options={accountOptions}
            onChange={(e) => f.patch({ account: e.target.value })}
          />
        )}
        {kind === "contra" && (
          <>
            <Select
              label={t("accounting.entry.account.contraTo")}
              value={f.state.toAccount}
              options={accountOptions}
              onChange={(e) => f.patch({ toAccount: e.target.value })}
            />
            <MoneyInput
              label={t("accounting.documents.amount")}
              value={f.state.amount}
              currency={currency}
              onChange={(amount) => f.patch({ amount })}
            />
          </>
        )}
      </div>
      {kind === "journal" && (
        <>
          <EntryItems
            rows={f.state.items}
            onChange={(items) => f.patch({ items })}
            ledgers={usable}
            currency={currency}
            amountLabel={t("accounting.entry.debit")}
          />
          <EntryItems
            rows={f.state.creditItems}
            onChange={(creditItems) => f.patch({ creditItems })}
            ledgers={usable}
            currency={currency}
            amountLabel={t("accounting.entry.credit")}
          />
          <p className="text-sm">
            {t("accounting.entry.debit")}:{" "}
            <MoneyDisplay minorUnits={f.total.toString()} currency={currency} />{" "}
            · {t("accounting.entry.credit")}:{" "}
            <MoneyDisplay
              minorUnits={f.creditTotal.toString()}
              currency={currency}
            />
          </p>
        </>
      )}
      {(kind === "payment" || kind === "receipt") && (
        <EntryItems
          rows={f.state.items}
          onChange={(items) => f.patch({ items })}
          ledgers={usable}
          currency={currency}
          amountLabel={t(`accounting.entry.items.${kind}`)}
        />
      )}
    </>
  );
}
