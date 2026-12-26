import { useTranslation } from "react-i18next";
import { useToast } from "@boilerplate/ui-common";

/** Runs a change and says why if it was refused. */
export function useExitAct() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  return async (work: () => Promise<unknown>) => {
    try {
      await work();
      return true;
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("people.loadFailed"),
        "error",
      );
      return false;
    }
  };
}
