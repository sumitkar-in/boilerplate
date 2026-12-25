import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  getLedgerReport,
  type LedgerFilters,
  type LedgerReport,
  type Range,
} from "../api";

const TYPING_PAUSE_MS = 300;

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
  // Only the newest request may set the rows: a slow earlier one would show another filter's lines.
  const latest = useRef(0);

  const load = useCallback(async () => {
    if (!ledgerId) return;
    const mine = ++latest.current;
    try {
      setError("");
      const next = await getLedgerReport({
        ...(JSON.parse(key) as Query),
        ledgerId,
        limit: pageSize,
        offset: page * pageSize,
      });
      if (mine === latest.current) setReport(next);
    } catch (e) {
      if (mine !== latest.current) return;
      setError(e instanceof Error ? e.message : t("accounting.loadFailed"));
    }
  }, [ledgerId, key, page, pageSize, t]);
  useEffect(() => {
    const timer = setTimeout(() => void load(), TYPING_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [load]);

  return { report, setReport, error, load };
}
