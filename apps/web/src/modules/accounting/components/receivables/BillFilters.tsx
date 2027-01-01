import { useTranslation } from "react-i18next";
import { Select } from "@boilerplate/ui-common";
import type { BillFilters, BillStatus, Direction } from "../../api/receivables";
import { BranchFilterSelect } from "../branches/BranchFilterSelect";
import { PartySelect } from "./PartySelect";

type Props = { value: BillFilters; onChange: (next: BillFilters) => void };

const STATUSES: Array<BillStatus | "all"> = [
  "all",
  "open",
  "settled",
  "reversed",
];

/** Bill filters: direction, status and party. All three are sent to the server. */
export function BillFiltersBar({ value, onChange }: Props) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-end gap-3 border-b border-[var(--border)] px-4 py-3 [&_.ui-field]:mb-0!">
      <div className="w-full md:w-36">
        <Select
          label={t("accounting.bills.direction")}
          value={value.direction ?? ""}
          options={[
            { value: "", label: t("accounting.bills.both") },
            { value: "receivable", label: t("accounting.bills.receivable") },
            { value: "payable", label: t("accounting.bills.payable") },
          ]}
          onChange={(e) =>
            onChange({
              ...value,
              direction: (e.target.value || undefined) as Direction | undefined,
            })
          }
        />
      </div>
      <div className="w-full md:w-36">
        <Select
          label={t("accounting.bills.status")}
          value={value.status ?? "all"}
          options={STATUSES.map((s) => ({
            value: s,
            label: t(`accounting.bills.statuses.${s}`),
          }))}
          onChange={(e) =>
            onChange({ ...value, status: e.target.value as BillStatus | "all" })
          }
        />
      </div>
      <BranchFilterSelect
        value={value.branchId ?? ""}
        onChange={(branchId) =>
          onChange({ ...value, branchId: branchId || undefined })
        }
      />
      <PartySelect
        className="min-w-60"
        value={value.partyId ?? ""}
        onChange={(partyId) =>
          onChange({ ...value, partyId: partyId || undefined })
        }
      />
    </div>
  );
}
