import { useToast } from "@boilerplate/ui-common";
import { useTranslation } from "react-i18next";

/** Runs a change and says how it went. Resolves to false when it failed. */
export function useAct() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  return async (change: () => Promise<unknown>) => {
    try {
      await change();
      showToast(t("onboarding.saved"), "success");
      return true;
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("onboarding.failed"),
        "error",
      );
      return false;
    }
  };
}
