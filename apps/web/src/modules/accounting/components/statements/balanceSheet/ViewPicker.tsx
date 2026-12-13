import { useTranslation } from "react-i18next";
import { Select } from "@boilerplate/ui-common";
import { BALANCE_SHEET_VIEWS, type BalanceSheetView } from "./views";

/** Chooses how the balance sheet is laid out; the choice is remembered in this browser. */
export function ViewPicker({
  value,
  onChange,
}: {
  value: BalanceSheetView;
  onChange: (view: BalanceSheetView) => void;
}) {
  const { t } = useTranslation();
  return (
    <Select
      label={t("accounting.statements.view")}
      value={value}
      options={BALANCE_SHEET_VIEWS.map((v) => ({
        value: v,
        label: t(`accounting.statements.views.${v}`),
      }))}
      onChange={(e) => onChange(e.target.value as BalanceSheetView)}
    />
  );
}
