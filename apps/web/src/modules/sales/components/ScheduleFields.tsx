import { useTranslation } from "react-i18next";
import {
  Input,
  SearchableSelect,
  Select,
  Switch,
} from "@boilerplate/ui-common";
import {
  SALES_FREQUENCIES,
  type SalesFrequency,
} from "@boilerplate/contracts";
import { BranchSelect } from "../../accounting";
import type { useScheduleForm } from "./useScheduleForm";
import { useParties } from "./useParties";

export function ScheduleFields({
  form,
}: {
  form: ReturnType<typeof useScheduleForm>;
}) {
  const { t } = useTranslation();
  const parties = useParties(false);
  const { head, set } = form;
  return (
    <div className="mb-3 grid gap-2 sm:grid-cols-2">
      <Input
        label={t("sales.name")}
        value={head.name}
        onChange={(e) => set({ name: e.target.value })}
      />
      <SearchableSelect
        label={t("sales.customer")}
        value={head.partyId}
        options={[
          { value: "", label: t("sales.choose") },
          ...parties.map((p) => ({ value: p.id, label: p.name })),
        ]}
        onValueChange={(partyId) => set({ partyId })}
      />
      <Select
        label={t("sales.every")}
        value={head.frequency}
        options={SALES_FREQUENCIES.map((f) => ({
          value: f,
          label: t(`sales.frequency.${f}`),
        }))}
        onChange={(e) => set({ frequency: e.target.value as SalesFrequency })}
      />
      <BranchSelect
        value={head.branchId}
        onChange={(branchId) => set({ branchId })}
      />
      <Input
        label={t("sales.startDate")}
        type="date"
        value={head.startDate}
        onChange={(e) => set({ startDate: e.target.value })}
      />
      <Input
        label={t("sales.endDate")}
        type="date"
        value={head.endDate}
        onChange={(e) => set({ endDate: e.target.value })}
      />
      <Switch
        checked={head.priceInclusive}
        label={t("sales.inclusive")}
        onChange={(priceInclusive) => set({ priceInclusive })}
      />
    </div>
  );
}
