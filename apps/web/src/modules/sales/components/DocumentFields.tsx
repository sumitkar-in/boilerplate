import { useTranslation } from "react-i18next";
import {
  Input,
  MoneyInput,
  SearchableSelect,
  Switch,
} from "@boilerplate/ui-common";
import type { SalesDocumentKind } from "@boilerplate/contracts";
import { BranchSelect } from "../../accounting";
import { useBaseCurrency } from "../../retail";
import type { useDocumentForm } from "./useDocumentForm";
import { useParties } from "./useParties";

type Props = {
  kind: SalesDocumentKind;
  form: ReturnType<typeof useDocumentForm>;
};

export function DocumentFields({ kind, form }: Props) {
  const { t } = useTranslation();
  const currency = useBaseCurrency();
  const buying = kind === "purchase_order";
  const parties = useParties(buying);
  const { head, set } = form;
  return (
    <div className="mb-3 grid gap-2 sm:grid-cols-2">
      <SearchableSelect
        label={t(buying ? "sales.supplier" : "sales.customer")}
        value={head.partyId}
        options={[
          { value: "", label: t("sales.choose") },
          ...parties.map((p) => ({ value: p.id, label: p.name })),
        ]}
        onValueChange={(partyId) => set({ partyId })}
      />
      <BranchSelect
        value={head.branchId}
        onChange={(branchId) => set({ branchId })}
      />
      <Input
        label={t("sales.date")}
        type="date"
        value={head.documentDate}
        onChange={(e) => set({ documentDate: e.target.value })}
      />
      <Input
        label={t("sales.validUntil")}
        type="date"
        value={head.validUntil}
        onChange={(e) => set({ validUntil: e.target.value })}
      />
      <MoneyInput
        label={t("sales.billDiscount")}
        currency={currency}
        value={head.billDiscountMinor}
        onChange={(billDiscountMinor) => set({ billDiscountMinor })}
      />
      <Input
        label={t("sales.notes")}
        value={head.notes}
        onChange={(e) => set({ notes: e.target.value })}
      />
      <Switch
        checked={head.priceInclusive}
        label={t("sales.inclusive")}
        onChange={(priceInclusive) => set({ priceInclusive })}
      />
    </div>
  );
}
