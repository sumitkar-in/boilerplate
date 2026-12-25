import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  useAsyncData,
  useServerTable,
  useToast,
} from "@boilerplate/ui-common";
import type { VisitorStatus } from "@boilerplate/contracts";
import { listVisitors, visitorSummary } from "../api";

function startOfToday(): string {
  const day = new Date();
  day.setHours(0, 0, 0, 0);
  return day.toISOString();
}

export function useVisitorsData() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const table = useServerTable();
  const [status, setStatusValue] = useState<VisitorStatus | "">("");
  const failed = t("visitors.loadFailed");

  const loadRows = useCallback(
    () =>
      listVisitors({
        ...table.query,
        filters: status
          ? JSON.stringify([
              { field: "status", operator: "equals", value: status },
            ])
          : undefined,
      }),
    [table.query, status],
  );
  const loadSummary = useCallback(() => visitorSummary(startOfToday()), []);
  const list = useAsyncData(loadRows, failed);
  const summary = useAsyncData(loadSummary, failed);

  const setStatus = (next: VisitorStatus | "") => {
    setStatusValue(next);
    table.setPage(0);
  };

  /** Runs a write, reports the outcome, and refreshes the list and counts. */
  async function run(work: () => Promise<unknown>, done: string) {
    try {
      await work();
      showToast(done, "success");
      return true;
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("visitors.actionFailed"),
        "error",
      );
      return false;
    } finally {
      // Also after a failure: a conflict means the screen is out of date.
      await Promise.all([list.reload(), summary.reload()]);
    }
  }

  return { table, status, setStatus, list, summary: summary.data, run };
}
