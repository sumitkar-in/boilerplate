import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  RECURRING_FREQUENCIES,
  type RecurringFrequency,
} from "@boilerplate/contracts";
import { Button, useToast } from "@boilerplate/ui-common";
import { createRecurring } from "../../api/recurring";

/** Turns one's own draft into a schedule. */
export function RepeatDraft({ draftId }: { draftId: string }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [frequency, setFrequency] = useState<RecurringFrequency>("monthly");
  const [startDate, setStart] = useState("");
  const [endDate, setEnd] = useState("");
  const [autoPost, setAutoPost] = useState(false);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      await createRecurring({
        draftId,
        name: name.trim(),
        frequency,
        startDate,
        endDate: endDate || undefined,
        autoPost,
      });
      showToast(t("accounting.recurring.saved"), "success");
      setOpen(false);
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.drafts.failed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
  }

  if (!open)
    return (
      <div>
        <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
          {t("accounting.recurring.repeat")}
        </Button>
      </div>
    );
  return (
    <fieldset className="flex flex-wrap items-end gap-2 text-sm">
      <label>
        {t("accounting.recurring.name")}
        <input
          className="ui-input"
          value={name}
          maxLength={120}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label>
        {t("accounting.recurring.frequency")}
        <select
          className="ui-input"
          value={frequency}
          onChange={(e) => setFrequency(e.target.value as RecurringFrequency)}
        >
          {RECURRING_FREQUENCIES.map((f) => (
            <option key={f} value={f}>
              {t(`accounting.recurring.frequencies.${f}`)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("accounting.recurring.start")}
        <input
          type="date"
          className="ui-input"
          value={startDate}
          onChange={(e) => setStart(e.target.value)}
        />
      </label>
      <label>
        {t("accounting.recurring.end")}
        <input
          type="date"
          className="ui-input"
          value={endDate}
          onChange={(e) => setEnd(e.target.value)}
        />
      </label>
      <label className="flex flex-row! items-center gap-2">
        <input
          type="checkbox"
          checked={autoPost}
          onChange={(e) => setAutoPost(e.target.checked)}
        />
        {t("accounting.recurring.autoPost")}
      </label>
      <Button
        size="sm"
        variant="primary"
        disabled={busy || !name.trim() || !startDate}
        onClick={() => void save()}
      >
        {t("accounting.entries.save")}
      </Button>
    </fieldset>
  );
}
