import { useTranslation } from "react-i18next";
import { Select } from "@boilerplate/ui-common";
import { useCostCentres } from "../costCentres/useCostCentres";

export type TrialView = {
  costCentreId: string;
  includeZero: boolean;
  compare: boolean;
  grouped: boolean;
};
type Props = { view: TrialView; bounded: boolean; onChange: (view: TrialView) => void };

export function TrialBalanceOptions({ view, bounded, onChange }: Props) {
  const { t } = useTranslation();
  const { options } = useCostCentres();
  const check = (key: "includeZero" | "compare" | "grouped", disabled = false) => (
    <label className="flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={view[key] && !disabled}
        disabled={disabled}
        onChange={(e) => onChange({ ...view, [key]: e.target.checked })}
      />
      {t(`accounting.columns.${key === "compare" ? "comparePreviousYear" : key}`)}
    </label>
  );
  return (
    <div className="flex flex-wrap items-end gap-4">
      {options.length > 0 && (
        <Select
          label={t("accounting.costCentres.one")}
          value={view.costCentreId}
          options={[{ value: "", label: t("accounting.statements.allCentres") }, ...options]}
          onChange={(e) => onChange({ ...view, costCentreId: e.target.value })}
        />
      )}
      {check("grouped")}
      {check("includeZero")}
      {check("compare", !bounded)}
    </div>
  );
}
