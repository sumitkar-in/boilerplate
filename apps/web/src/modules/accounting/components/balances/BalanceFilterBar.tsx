import { useTranslation } from "react-i18next";
import { Input } from "@boilerplate/ui-common";
import type { BalanceFilters } from "../../api/partyBalances";
import { BranchFilterSelect } from "../branches/BranchFilterSelect";
import { PartySelect } from "../receivables/PartySelect";

type Props = {
  value: BalanceFilters;
  onChange: (next: BalanceFilters) => void;
  compare?: boolean;
};

export function BalanceFilterBar({ value, onChange, compare }: Props) {
  const { t } = useTranslation();
  const set = (patch: BalanceFilters) => onChange({ ...value, ...patch });
  return (
    <div className="flex flex-wrap items-end gap-3 px-4 py-2 [&_.ui-field]:mb-0!">
      <div className="w-full md:w-40">
        <Input
          type="date"
          label={t("accounting.ageing.asOf")}
          value={value.asOf ?? ""}
          onChange={(e) => set({ asOf: e.target.value || undefined })}
        />
      </div>
      {compare && (
        <div className="w-full md:w-40">
          <Input
            type="date"
            label={t("accounting.balances.compareTo")}
            value={value.compareTo ?? ""}
            onChange={(e) => set({ compareTo: e.target.value || undefined })}
          />
        </div>
      )}
      <BranchFilterSelect
        value={value.branchId ?? ""}
        onChange={(branchId) => set({ branchId: branchId || undefined })}
      />
      <PartySelect
        className="min-w-60"
        value={value.partyId ?? ""}
        onChange={(partyId) => set({ partyId: partyId || undefined })}
      />
    </div>
  );
}
