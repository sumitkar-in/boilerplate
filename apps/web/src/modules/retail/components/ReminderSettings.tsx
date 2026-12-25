import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  Switch,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { getReminders, saveReminders } from "../api/suppliers";

/** Who is mailed when supplier bills fall due. */
export function ReminderSettings() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("retail.failed");
  const { data, reload } = useAsyncData(getReminders, failed);
  const [draft, setDraft] = useState<{
    enabled: boolean;
    text: string;
    days: string;
  }>();
  if (!data) return null;
  const form = draft ?? {
    enabled: data.enabled,
    text: data.recipients.join(", "),
    days: String(data.daysBefore),
  };

  async function save() {
    try {
      await saveReminders({
        enabled: form.enabled,
        recipients: form.text
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        daysBefore: Number(form.days) || 0,
      });
      await reload();
      setDraft(undefined);
      showToast(t("retail.settings.saved"), "success");
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  }

  return (
    <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
      <h2 className="mb-3 text-base font-semibold">
        {t("retail.suppliers.reminders")}
      </h2>
      <Switch
        checked={form.enabled}
        onChange={(enabled) => setDraft({ ...form, enabled })}
        label={t("retail.suppliers.remindersOn")}
      />
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Input
          label={t("retail.suppliers.recipients")}
          value={form.text}
          onChange={(e) => setDraft({ ...form, text: e.target.value })}
        />
        <Input
          type="number"
          min={0}
          max={90}
          label={t("retail.suppliers.daysBefore")}
          value={form.days}
          onChange={(e) => setDraft({ ...form, days: e.target.value })}
        />
      </div>
      <Button variant="primary" disabled={!draft} onClick={() => void save()}>
        {t("retail.save")}
      </Button>
    </section>
  );
}
