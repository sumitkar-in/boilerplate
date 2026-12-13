import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@boilerplate/ui-common";

export function useAct(onDone: () => void, onClose: () => void) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);
  async function act(work: () => Promise<unknown>, done: string) {
    setSaving(true);
    try {
      await work();
      showToast(done, "success");
      onDone();
      onClose();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("assets.loadFailed"),
        "error",
      );
    } finally {
      setSaving(false);
    }
  }
  return { saving, act };
}
