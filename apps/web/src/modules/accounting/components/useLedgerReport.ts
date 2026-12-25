import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  getLedgerReport,
  type LedgerFilters,
  type LedgerReport,
  type Range,
} from "../api";

type Query = Range & LedgerFilters & { costCentreId?: string };

/** One page of a ledger's report, reloaded when the ledger or any filter changes. */
export function useLedgerReport(
  ledgerId: string,
  query: Query,
  page: number,
  pageSize: number,
) {
  const { t } = useTranslation();
  const [report, setReport] = useState<LedgerReport | null>(null);
  const [error, setError] = useState("");
  // The query object is new on every render; its content is what matters.
  const key = JSON.stringify(query);

  const load = useCallback(async () => {
    if (!ledgerId) return;
    try {
      setError("");
      setReport(
        await getLedgerReport({
          ...(JSON.parse(key) as Query),
          ledgerId,
          limit: pageSize,
          offset: page * pageSize,
        }),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : t("accounting.loadFailed"));
    }
  }, [ledgerId, key, page, pageSize, t]);
  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  return { report, setReport, error, load };
}
