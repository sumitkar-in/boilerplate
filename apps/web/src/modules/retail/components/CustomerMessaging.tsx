import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  Switch,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import {
  getMessaging,
  saveMessaging,
  type Messaging,
} from "../api/customerExtras";

const days = (v: string) => (v === "" ? null : Number(v));

/** Which emails customers get about their own money. */
export function CustomerMessaging() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { data } = useAsyncData(getMessaging, t("retail.failed"));
  const [edits, setEdits] = useState<Partial<Messaging>>({});
  if (!data) return null;
  const form = { ...data, ...edits };
  const set = (patch: Partial<Messaging>) => setEdits({ ...edits, ...patch });
  const save = () =>
    saveMessaging(form)
      .then(() => showToast(t("retail.settings.saved"), "success"))
      .catch((e: unknown) =>
        showToast(e instanceof Error ? e.message : t("retail.failed"), "error"),
      );
  return (
    <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
      <h2 className="mb-1 text-base font-semibold">
        {t("retail.messaging.title")}
      </h2>
      <p className="mb-3 text-xs text-[var(--text-muted)]">
        {t("retail.messaging.hint")}
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Input
          type="number"
          min={0}
          max={60}
          label={t("retail.messaging.dueAlertDays")}
          value={form.dueAlertDays ?? ""}
          onChange={(e) => set({ dueAlertDays: days(e.target.value) })}
        />
        <Input
          type="number"
          min={1}
          max={90}
          label={t("retail.messaging.overdueEveryDays")}
          value={form.overdueEveryDays ?? ""}
          onChange={(e) => set({ overdueEveryDays: days(e.target.value) })}
        />
      </div>
      <Switch
        checked={form.receipts}
        label={t("retail.messaging.receipts")}
        onChange={(receipts) => set({ receipts })}
      />
      <Button
        className="mt-3"
        variant="primary"
        disabled={Object.keys(edits).length === 0}
        onClick={() => void save()}
      >
        {t("retail.save")}
      </Button>
    </section>
  );
}
