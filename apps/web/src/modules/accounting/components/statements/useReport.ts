import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

/** Loads a report again whenever `load` changes; a failed load keeps no stale figures. */
export function useReport<T>(load: () => Promise<T>) {
  const { t } = useTranslation();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const reload = useCallback(async () => {
    try {
      setError("");
      setData(await load());
    } catch (e) {
      setData(null);
      setError(e instanceof Error ? e.message : t("accounting.loadFailed"));
    }
  }, [load, t]);
  useEffect(() => {
    const timer = setTimeout(() => void reload(), 0);
    return () => clearTimeout(timer);
  }, [reload]);
  return { data, error, reload };
}
