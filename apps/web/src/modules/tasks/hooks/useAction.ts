import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@boilerplate/ui-common";

/** Runs a request and reports its failure as a toast. Resolves to false when it failed. */
export function useAction() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useCallback(
    async (action: () => Promise<unknown>, success?: string) => {
      try {
        await action();
        if (success) showToast(success, "success");
        return true;
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : t("tasks.requestFailed"),
          "error",
        );
        return false;
      }
    },
    [showToast, t],
  );
}
