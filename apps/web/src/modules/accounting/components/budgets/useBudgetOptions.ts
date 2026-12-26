import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useAsyncData } from "@boilerplate/ui-common";
import { getPeriods } from "../../api";
import { listBranches } from "../../api/branches";
import { listAllCostCentres } from "../../api/costCentres";
import { listLedgers } from "../../api/documents";

/** What a budget line can name. A session that may not read centres or branches gets none. */
export function useBudgetOptions() {
  const { t } = useTranslation();
  const load = useCallback(async () => {
    const [periods, ledgers, centres, branches] = await Promise.all([
      getPeriods(),
      listLedgers(),
      listAllCostCentres().catch(() => []),
      listBranches(true).catch(() => []),
    ]);
    return {
      currency: periods.baseCurrency,
      ledgers: ledgers.rows.filter(
        (l) => !l.isSystem && l.nature !== "equity" && l.nature !== "liability",
      ),
      centres,
      branches,
    };
  }, []);
  return useAsyncData(load, t("accounting.loadFailed"));
}

export type BudgetOptions = NonNullable<
  ReturnType<typeof useBudgetOptions>["data"]
>;

/** "Account · centre · branch" for one line or variance row. */
export function lineName(
  options: BudgetOptions,
  line: {
    ledgerId: string;
    costCentreId?: string | null;
    branchId?: string | null;
  },
) {
  return [
    options.ledgers.find((l) => l.id === line.ledgerId)?.name,
    options.centres.find((c) => c.id === line.costCentreId)?.name,
    options.branches.find((b) => b.id === line.branchId)?.name,
  ]
    .filter(Boolean)
    .join(" · ");
}

export const lineKey = (l: {
  ledgerId: string;
  costCentreId?: string | null;
  branchId?: string | null;
}) => `${l.ledgerId}:${l.costCentreId ?? ""}:${l.branchId ?? ""}`;
