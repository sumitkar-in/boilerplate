import { useTranslation } from "react-i18next";
import { useToast } from "@boilerplate/ui-common";

/** Runs a save and says why if it failed. Resolves to whether it worked. */
export function useRun() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  return async (work: () => Promise<unknown>) => {
    try {
      await work();
      showToast(t("accounting.petty.done"), "success");
      return true;
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.drafts.failed"),
        "error",
      );
      return false;
    }
  };
}
