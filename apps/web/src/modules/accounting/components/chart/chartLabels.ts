import type { TFunction } from "i18next";
import type { AccountNature } from "@boilerplate/ui-common";

export function chartLabels(t: TFunction) {
  const natures: Record<AccountNature, string> = {
    asset: t("accounting.nature.asset"),
    liability: t("accounting.nature.liability"),
    equity: t("accounting.nature.equity"),
    income: t("accounting.nature.income"),
    expense: t("accounting.nature.expense"),
  };
  const chart = (key: string) => t(`accounting.chart.${key}`);
  return {
    natures,
    name: chart("name"),
    code: chart("code"),
    nature: chart("nature"),
    system: chart("system"),
    viewTransactions: chart("viewTransactions"),
    opening: chart("opening"),
    balance: chart("balance"),
    debit: chart("debit"),
    credit: chart("credit"),
    inactive: chart("inactive"),
    duplicate: chart("duplicate"),
  };
}
