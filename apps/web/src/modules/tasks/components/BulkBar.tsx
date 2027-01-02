import { useToast } from "@boilerplate/ui-common";
import { Button, ConfirmDialog, Select } from "@boilerplate/ui-common";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Employee } from "../../employees/api";
import {
  bulkDeleteTasks,
  bulkUpdateTasks,
  type TaskInput,
  type TaskSprint,
} from "../api";
import { useAction } from "../hooks/useAction";
import { useTaskOptions } from "./options";

export function BulkBar(props: {
  ids: string[];
  sprints: TaskSprint[];
  employees: Employee[];
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const run = useAction();
  const { showToast } = useToast();
  const options = useTaskOptions();
  const [confirming, setConfirming] = useState(false);

  async function apply(input: TaskInput) {
    let waiting = 0;
    const work = async () => {
      waiting = (await bulkUpdateTasks(props.ids, input)).waiting;
    };
    const saved = await run(work, t("tasks.saved"));
    if (waiting)
      showToast(t("tasks.approval.waitingCount", { count: waiting }), "success");
    if (saved)
      props.onDone();
  }

  const groups = [
    ["status", options.statuses],
    ["priority", options.priorities],
    [
      "sprintId",
      [
        { value: "none", label: t("tasks.backlog") },
        ...props.sprints
          .filter((s) => s.status !== "closed")
          .map((s) => ({ value: s.id, label: s.name })),
      ],
    ],
    [
      "primaryAssigneeId",
      props.employees.map((e) => ({ value: e.id, label: e.name })),
    ],
  ] as const;

  return (
    <div className="flex flex-wrap items-end gap-2">
      <span>{t("tasks.selected", { count: props.ids.length })}</span>
      {groups.map(([key, list]) => (
        <Select
          key={key}
          label={t(`tasks.fields.${key}`)}
          value=""
          options={[{ value: "", label: t("tasks.keep") }, ...list]}
          onChange={(event) => {
            const value = event.target.value;
            if (value)
              void apply({ [key]: value === "none" ? null : value });
          }}
        />
      ))}
      <Button variant="outline" size="sm" onClick={() => setConfirming(true)}>
        {t("tasks.delete")}
      </Button>
      <ConfirmDialog
        isOpen={confirming}
        title={t("tasks.deleteTitle")}
        message={t("tasks.deleteMany", { count: props.ids.length })}
        confirmLabel={t("tasks.delete")}
        cancelLabel={t("tasks.cancel")}
        danger
        onCancel={() => setConfirming(false)}
        onConfirm={() =>
          void run(() => bulkDeleteTasks(props.ids)).then((ok) => {
            setConfirming(false);
            if (ok) props.onDone();
          })
        }
      />
    </div>
  );
}
