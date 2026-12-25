import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@boilerplate/ui-common";
import {
  getChartBalances,
  getChartTree,
  type ChartBalances,
  type ChartNode,
} from "../../api";

export function useChart() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [tree, setTree] = useState<ChartNode[] | null>(null);
  const [balances, setBalances] = useState<ChartBalances | null>(null);

  const load = useCallback(async () => {
    try {
      setTree(await getChartTree());
      // The columns are left out for someone who may not read reports.
      setBalances(await getChartBalances().catch(() => null));
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.loadFailed"),
        "error",
      );
      setTree([]);
    }
  }, [showToast, t]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  return { tree, balances, load };
}
