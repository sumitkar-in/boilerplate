import { useTranslation } from "react-i18next";
import { Input, Select } from "@boilerplate/ui-common";
import type { PartyOption } from "../../api/documents";
import type { FxInvoiceBody } from "../../api/fx";
import { BranchSelect } from "../branches/BranchSelect";

export type Head = {
  partyId: string;
  date: string;
  currency: string;
  rate: string;
  billNo: string;
  dueDate: string;
  branchId: string;
};

/** Who the invoice is with, its date, its currency and the rate to convert it at. */
export function ForeignHeader({
  kind,
  head,
  parties,
  onKind,
  onChange,
  onBranch,
}: {
  kind: FxInvoiceBody["kind"];
  head: Head;
  parties: PartyOption[];
  onKind: (kind: FxInvoiceBody["kind"]) => void;
  onChange: (head: Head) => void;
  onBranch: (branchId: string) => void;
}) {
  const { t } = useTranslation();
  const set = (key: keyof Head) => (e: { target: { value: string } }) =>
    onChange({ ...head, [key]: e.target.value });
  return (
    <>
      <Select
        label={t("accounting.fx.kind")}
        value={kind}
        options={(["sales", "purchase"] as const).map((v) => ({
          value: v,
          label: t(`accounting.fx.${v}`),
        }))}
        onChange={(e) => onKind(e.target.value as FxInvoiceBody["kind"])}
      />
      <Select
        label={t("accounting.receivables.party")}
        value={head.partyId}
        options={[
          { value: "", label: t("accounting.fx.choose") },
          ...parties.map((p) => ({ value: p.id, label: `${p.code} ${p.name}` })),
        ]}
        onChange={set("partyId")}
      />
      {kind === "purchase" && (
        <Input
          label={t("accounting.fx.vendorNumber")}
          value={head.billNo}
          maxLength={64}
          onChange={set("billNo")}
        />
      )}
      <Input
        type="date"
        label={t("accounting.fx.date")}
        value={head.date}
        onChange={set("date")}
      />
      <Input
        type="date"
        label={t("accounting.fx.dueDate")}
        value={head.dueDate}
        onChange={set("dueDate")}
      />
      <BranchSelect value={head.branchId} onChange={onBranch} />
      <Input
        label={t("accounting.fx.currency")}
        value={head.currency}
        maxLength={3}
        onChange={(e) =>
          onChange({ ...head, currency: e.target.value.toUpperCase() })
        }
      />
      <Input
        label={t("accounting.fx.rate", { currency: head.currency })}
        inputMode="decimal"
        value={head.rate}
        onChange={set("rate")}
      />
    </>
  );
}
