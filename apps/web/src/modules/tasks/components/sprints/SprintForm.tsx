import { useBusy } from "../../hooks/useBusy";
import {
  TASK_INPUT_LIMITS,
  TASK_SPRINT_STATUSES,
} from "@boilerplate/contracts";
import { Button, Input, Select, Textarea } from "@boilerplate/ui-common";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { saveSprint, type TaskSprint } from "../../api";
import { useAction } from "../../hooks/useAction";
import { toDateInput } from "../format";

/** Keyed by sprint id by the caller, so switching sprint resets the draft. */
export function SprintForm({
  projectId,
  sprint,
  onSaved,
}: {
  projectId: string;
  sprint: TaskSprint | null;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const run = useAction();
  const { busy, once } = useBusy();
  const [draft, setDraft] = useState({
    name: sprint?.name ?? "",
    goal: sprint?.goal ?? "",
    status: sprint?.status ?? ("planned" as const),
    startDate: toDateInput(sprint?.startDate),
    endDate: toDateInput(sprint?.endDate),
  });
  const change = (patch: Partial<typeof draft>) =>
    setDraft((d) => ({ ...d, ...patch }));

  async function save() {
    const input = {
      ...draft,
      startDate: draft.startDate || null,
      endDate: draft.endDate || null,
      ...(sprint ? {} : { projectId }),
    };
    if (await run(() => saveSprint(sprint?.id ?? null, input), t("tasks.saved")))
      onSaved();
  }

  return (
    <div className="flex flex-col gap-2">
      <h2>{t(sprint ? "tasks.sprint.edit" : "tasks.sprint.create")}</h2>
      <Input
        label={t("tasks.sprint.name")}
        maxLength={TASK_INPUT_LIMITS.sprintName}
        value={draft.name}
        onChange={(e) => change({ name: e.target.value })}
      />
      <Textarea
        label={t("tasks.sprint.goal")}
        maxLength={TASK_INPUT_LIMITS.sprintGoal}
        value={draft.goal}
        rows={2}
        onChange={(e) => change({ goal: e.target.value })}
      />
      <Select
        label={t("tasks.fields.status")}
        value={draft.status}
        options={TASK_SPRINT_STATUSES.filter(
          // Closing has its own dialog, which asks where unfinished tasks go.
          (value) => value !== "closed" || sprint?.status === "closed",
        ).map((value) => ({
          value,
          label: t(`tasks.sprint.status.${value}`),
        }))}
        onChange={(e) =>
          change({ status: e.target.value as TaskSprint["status"] })
        }
      />
      <Input
        label={t("tasks.sprint.start")}
        type="date"
        value={draft.startDate}
        onChange={(e) => change({ startDate: e.target.value })}
      />
      <Input
        label={t("tasks.sprint.end")}
        type="date"
        value={draft.endDate}
        onChange={(e) => change({ endDate: e.target.value })}
      />
      <Button
        variant="primary"
        disabled={busy || !draft.name.trim()}
        onClick={() => void once(() => save())}
      >
        {t("tasks.save")}
      </Button>
    </div>
  );
}
