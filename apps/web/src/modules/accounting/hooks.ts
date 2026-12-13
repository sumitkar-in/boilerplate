import { useCallback, useEffect, useState } from "react";
import { useAccess, useToast } from "@boilerplate/ui-common";
import { useTranslation } from "react-i18next";

/** Loads a small, bounded reference list once and on demand. Server-paged tables use useServerTable instead. */
export function useLoad<T>(load: () => Promise<T>) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [data, setData] = useState<T | null>(null);
  const reload = useCallback(async () => {
    try {
      setData(await load());
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.loadFailed"),
        "error",
      );
    }
  }, [load, showToast, t]);
  useEffect(() => {
    const timer = setTimeout(() => void reload(), 0);
    return () => clearTimeout(timer);
  }, [reload]);
  return { data, reload };
}

/**
 * Whether this session may change accounting set-up (install the default chart, voucher types). Convenience
 * only: the server enforces `accounting:*:create`, and an impersonation session is read-only.
 */
export function useCanConfigure(): boolean {
  return useAccess().canConfigure;
}
