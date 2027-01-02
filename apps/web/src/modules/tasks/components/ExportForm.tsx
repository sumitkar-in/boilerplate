import { useBusy } from "../hooks/useBusy";
import {
  TASK_EXPORT_FORMATS,
  TASK_REPEAT_FREQUENCIES,
  type TaskExportFormat,
  type TaskRepeatFrequency,
} from "@boilerplate/contracts";
import { Button, Select } from "@boilerplate/ui-common";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { createExportSchedule } from "../api";
import type { TaskProject } from "../api/types";
import { useAction } from "../hooks/useAction";

export function ExportForm({
  projects,
  onAdded,
}: {
  projects: TaskProject[];
  onAdded: () => void;
}) {
  const { t } = useTranslation();
  const run = useAction();
  const { busy, once } = useBusy();
  const [projectId, setProjectId] = useState("");
  const [format, setFormat] = useState<TaskExportFormat>("csv");
  const [frequency, setFrequency] = useState<TaskRepeatFrequency>("weekly");

  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void once(() =>
          run(() =>
            createExportSchedule({
              projectId: projectId || undefined,
              format,
              frequency,
            }),
          ).then((ok) => ok && onAdded()),
        );
      }}
    >
      <Select
        label={t("tasks.exports.project")}
        value={projectId}
        options={[
          { value: "", label: t("tasks.exports.allProjects") },
          ...projects.map((p) => ({ value: p.id, label: p.name })),
        ]}
        onChange={(event) => setProjectId(event.target.value)}
      />
      <Select
        label={t("tasks.exports.format")}
        value={format}
        options={TASK_EXPORT_FORMATS.map((value) => ({
          value,
          label: value.toUpperCase(),
        }))}
        onChange={(event) => setFormat(event.target.value as TaskExportFormat)}
      />
      <Select
        label={t("tasks.exports.frequency")}
        value={frequency}
        options={TASK_REPEAT_FREQUENCIES.map((value) => ({
          value,
          label: t(`tasks.exports.${value}`),
        }))}
        onChange={(event) =>
          setFrequency(event.target.value as TaskRepeatFrequency)
        }
      />
      <Button type="submit" size="sm" disabled={busy}>
        {t("tasks.exports.add")}
      </Button>
    </form>
  );
}
