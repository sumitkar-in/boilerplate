import { useTranslation } from "react-i18next";
import { Input, SearchableSelect, Select } from "@boilerplate/ui-common";
import { BranchSelect } from "../branches/BranchSelect";
import type { DocKind } from "../../api/documents";
import type { useDocumentForm } from "./useDocumentForm";

type Option = { value: string; label: string };
type Props = {
  kind: DocKind;
  form: ReturnType<typeof useDocumentForm>;
  partyKind: "vendor" | "customer";
  partyOptions: Option[];
  paidFromOptions: Option[];
};

/** The header fields of a document; which ones show depends on the kind and on paid-now versus on-credit. */
export function DocumentFields({
  kind,
  form: f,
  partyKind,
  partyOptions,
  paidFromOptions,
}: Props) {
  const { t } = useTranslation();
  const search = t("accounting.documents.search");
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      <Input
        type="date"
        label={t("accounting.documents.date")}
        value={f.date}
        onChange={(e) => f.setDate(e.target.value)}
      />
      <BranchSelect value={f.branchId} onChange={f.setBranchId} />
      {(kind !== "expense" || f.onCredit) && (
        <Input
          type="date"
          label={t("accounting.documents.dueDate")}
          value={f.dueDate}
          onChange={(e) => f.setDueDate(e.target.value)}
        />
      )}
      {kind === "expense" && (
        <Select
          label={t("accounting.documents.payment")}
          value={f.paidMode}
          options={[
            { value: "now", label: t("accounting.documents.paidNow") },
            { value: "credit", label: t("accounting.documents.onCredit") },
          ]}
          onChange={(e) => f.setPaidMode(e.target.value as "now" | "credit")}
        />
      )}
      {f.needsParty && (
        <SearchableSelect
          label={t(
            partyKind === "vendor"
              ? "accounting.documents.vendor"
              : "accounting.documents.customer",
          )}
          value={f.partyId}
          options={partyOptions}
          placeholder={t("accounting.documents.selectParty")}
          searchPlaceholder={search}
          onValueChange={f.setPartyId}
        />
      )}
      {f.onCredit && (
        <Input
          label={t("accounting.documents.billNo")}
          value={f.billNo}
          maxLength={64}
          onChange={(e) => f.setBillNo(e.target.value)}
        />
      )}
      {kind === "expense" && f.paidMode === "now" && (
        <SearchableSelect
          label={t("accounting.documents.paidFrom")}
          value={f.paidFromLedgerId}
          options={paidFromOptions}
          placeholder={t("accounting.documents.selectLedger")}
          searchPlaceholder={search}
          onValueChange={f.setPaidFrom}
        />
      )}
    </div>
  );
}
