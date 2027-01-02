import { useBusy } from "../../hooks/useBusy";
import { TASK_REPEAT_FREQUENCIES } from "@boilerplate/contracts";
import { Button, Input, Select } from "@boilerplate/ui-common";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { createRecurrence, saveTaskTemplate } from "../../api";
import { useAction } from "../../hooks/useAction";

/** Keep this task as a template, or have it made again on a schedule. */
export function ReuseTask({ taskId }: { taskId: string }) {
  const { t } = useTranslation();
  const run = useAction();
  const { busy, once } = useBusy();
  const [name, setName] = useState("");
  const [frequency, setFrequency] = useState("weekly");
  const [every, setEvery] = useState("1");
  const [startOn, setStartOn] = useState("");

  return (
    <section aria-label={t("tasks.reuse.title")} className="flex flex-col gap-2">
      <h3>{t("tasks.reuse.title")}</h3>
      <div className="flex flex-wrap items-end gap-2">
        <Input
          label={t("tasks.reuse.templateName")}
          value={name}
          maxLength={120}
          onChange={(e) => setName(e.target.value)}
        />
        <Button
          variant="outline"
          size="sm"
          disabled={busy || !name.trim()}
          onClick={() =>
            void once(() =>
              run(async () => {
                await saveTaskTemplate(taskId, name.trim());
                setName("");
              }, t("tasks.saved")),
            )
          }
        >
          {t("tasks.reuse.saveTemplate")}
        </Button>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <Input
          label={t("tasks.reuse.every")}
          type="number"
          min={1}
          value={every}
          onChange={(e) => setEvery(e.target.value)}
        />
        <Select
          label={t("tasks.reuse.period")}
          value={frequency}
          options={TASK_REPEAT_FREQUENCIES.map((value) => ({
            value,
            label: t(`tasks.reuse.frequency.${value}`),
          }))}
          onChange={(e) => setFrequency(e.target.value)}
        />
        <Input
          label={t("tasks.reuse.startOn")}
          type="date"
          value={startOn}
          onChange={(e) => setStartOn(e.target.value)}
        />
        <Button
          variant="outline"
          size="sm"
          disabled={busy || !startOn || Number(every) < 1}
          onClick={() =>
            void once(() =>
              run(async () => {
                await createRecurrence(taskId, {
                  frequency,
                  every: Number(every),
                  startOn,
                });
                setStartOn("");
              }, t("tasks.saved")),
            )
          }
        >
          {t("tasks.reuse.repeat")}
        </Button>
      </div>
    </section>
  );
}
