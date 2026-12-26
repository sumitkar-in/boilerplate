import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useAsyncData, useToast } from "@boilerplate/ui-common";
import { HELPDESK_PRIORITIES } from "@boilerplate/contracts";
import { saveSla, slaTargets } from "../api";

/** Clock hours allowed for each priority. Blank means no target. */
export function SlaForm() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { data, reload } = useAsyncData(slaTargets, t("helpdesk.failed"));
  const [typed, setTyped] = useState<Record<string, string>>({});
  if (!data) return null;
  const value = (priority: string) =>
    typed[priority] ??
    String(data.find((x) => x.priority === priority)?.hours ?? "");

  async function save() {
    try {
      await saveSla(
        HELPDESK_PRIORITIES.map((priority) => ({
          priority,
          hours: value(priority).trim() ? Number(value(priority)) : undefined,
        })),
      );
      showToast(t("helpdesk.targetsSaved"), "success");
      setTyped({});
      await reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("helpdesk.failed"), "error");
    }
  }

  return (
    <fieldset className="flex flex-wrap items-end gap-3">
      <legend>{t("helpdesk.targets")}</legend>
      {HELPDESK_PRIORITIES.map((priority) => (
        <label key={priority}>
          {t(`helpdesk.priorities.${priority}`)}
          <input
            type="number"
            min={1}
            value={value(priority)}
            onChange={(e) => setTyped({ ...typed, [priority]: e.target.value })}
          />
        </label>
      ))}
      <Button size="sm" onClick={() => void save()}>
        {t("helpdesk.saveTargets")}
      </Button>
    </fieldset>
  );
}
