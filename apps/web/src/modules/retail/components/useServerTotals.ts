import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@boilerplate/ui-common";
import type { Totals } from "../api/retail";

/** Wait this long after the last change before asking the server for the totals. */
const PREVIEW_DELAY_MS = 300;

/**
 * The totals of a draft, asked of the server as it changes. `key` describes the draft and is null while it
 * is not complete enough to price.
 */
export function useServerTotals(
  key: string | null,
  load: (key: string) => Promise<Totals>,
): Totals | null {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [result, setResult] = useState<{ key: string; totals: Totals }>();

  useEffect(() => {
    if (key === null) return;
    let stale = false;
    const timer = setTimeout(() => {
      load(key)
        .then((totals) => {
          if (!stale) setResult({ key, totals });
        })
        .catch((e: unknown) => {
          if (stale) return;
          showToast(
            e instanceof Error ? e.message : t("retail.failed"),
            "error",
          );
        });
    }, PREVIEW_DELAY_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [key, load, showToast, t]);

  return result && result.key === key ? result.totals : null;
}
