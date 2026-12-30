import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Select, useAsyncData } from "@boilerplate/ui-common";
import { listBills } from "../../api/receivables";

type Props = {
  partyId: string;
  value: string;
  onChange: (invoiceId: string) => void;
};

/** The most recent invoices offered to add to. */
const INVOICES = 100;

/** Turns a sales invoice into a debit note that adds to an earlier one of the same customer. */
export function AddsToInvoiceField({ partyId, value, onChange }: Props) {
  const { t } = useTranslation();
  const load = useCallback(
    () =>
      partyId
        ? listBills({
            partyId,
            direction: "receivable",
            status: "all",
            limit: INVOICES,
            offset: 0,
          })
        : Promise.resolve(null),
    [partyId],
  );
  const { data } = useAsyncData(load, t("accounting.loadFailed"));
  const invoices = (data?.rows ?? []).filter((b) => b.status !== "reversed");
  if (invoices.length === 0) return null;
  return (
    <Select
      label={t("accounting.documents.addsTo")}
      helperText={t("accounting.documents.addsToHelp")}
      value={invoices.some((b) => b.voucherId === value) ? value : ""}
      options={[
        { value: "", label: t("accounting.documents.addsToNone") },
        ...invoices.map((b) => ({ value: b.voucherId, label: b.billNo })),
      ]}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}
