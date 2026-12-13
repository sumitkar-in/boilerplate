import { useTranslation } from "react-i18next";
import { useToast } from "@boilerplate/ui-common";

/** Runs a write, says how it went and reloads the list. Returns whether it succeeded. */
export function useMasterActions(reload: () => Promise<unknown>) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  return async (work: () => Promise<unknown>, done: string) => {
    try {
      const res = await work();
      showToast(done, "success");
      if (
        res &&
        typeof res === "object" &&
        "warnings" in res &&
        Array.isArray((res as { warnings?: unknown[] }).warnings)
      ) {
        for (const w of (res as { warnings: Array<{ message?: string }> })
          .warnings) {
          if (w?.message) showToast(w.message, "info");
        }
      }
      await reload();
      return true;
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("inventory.loadFailed"),
        "error",
      );
      return false;
    }
  };
}
