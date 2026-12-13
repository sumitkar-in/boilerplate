import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DateRangeFilterBar } from "@boilerplate/ui-common";
import type { Range } from "../api";
import { BranchFilterSelect } from "./branches/BranchFilterSelect";

type Props = {
  onApply: (range: Range) => void;
  children?: React.ReactNode;
  /** Filters already in force, e.g. from a statement's link. */
  initial?: Range;
};

/** From/to date and branch filter shared by the reports. Empty ends mean "no limit"; the filters apply on Apply. */
export function RangeBar({ onApply, children, initial }: Props) {
  const { t } = useTranslation();
  const [branchId, setBranchId] = useState(initial?.branchId ?? "");
  return (
    <DateRangeFilterBar
      fromLabel={t("accounting.reports.from")}
      toLabel={t("accounting.reports.to")}
      applyLabel={t("accounting.reports.apply")}
      initialFrom={initial?.from}
      initialTo={initial?.to}
      onApply={(range) =>
        onApply({
          ...range,
          ...(branchId && { branchId }),
        })
      }
    >
      <BranchFilterSelect value={branchId} onChange={setBranchId} />
      {children}
    </DateRangeFilterBar>
  );
}
