import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";
import { DateRangeFilterBar } from "@boilerplate/ui-common";
import { SavedViews } from "../../../core/components/SavedViews";
import type { Range } from "../api";
import { BranchFilterSelect } from "./branches/BranchFilterSelect";
import { useUrlRange } from "./useUrlRange";

type Props = {
  onApply: (range: Range) => void;
  children?: React.ReactNode;
  /** Filters already in force, e.g. from a statement's link. */
  initial?: Range;
};

/**
 * From/to date and branch filter shared by the reports, with the person's saved views of them. Empty ends mean
 * "no limit"; the filters apply on Apply.
 */
export function RangeBar({ onApply, children, initial }: Props) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const fromUrl = useUrlRange();
  const [applied, setApplied] = useState<Range>(initial ?? fromUrl);
  // The date fields keep their own text, so a picked view remounts them.
  const [version, setVersion] = useState(0);
  const [branchId, setBranchId] = useState(applied.branchId ?? "");
  const apply = (range: Range) => {
    setApplied(range);
    onApply(range);
  };
  return (
    <>
      <DateRangeFilterBar
        key={version}
        fromLabel={t("accounting.reports.from")}
        toLabel={t("accounting.reports.to")}
        applyLabel={t("accounting.reports.apply")}
        initialFrom={applied.from}
        initialTo={applied.to}
        onApply={(range) =>
          apply({
            ...range,
            ...(branchId && { branchId }),
          })
        }
      >
        <BranchFilterSelect value={branchId} onChange={setBranchId} />
        {children}
      </DateRangeFilterBar>
      <div className="flex justify-end px-4">
        <SavedViews
          viewKey={`accounting.report.${pathname.split("/").pop()}`}
          current={applied}
          onApply={(state) => {
            const view = state as Range;
            setBranchId(view.branchId ?? "");
            setVersion((v) => v + 1);
            apply(view);
          }}
        />
      </div>
    </>
  );
}
