import { PeoplePicker } from "./PeoplePicker";
import { TASK_LIMITS, type TaskStatus } from "@boilerplate/contracts";
import { Button, Input, Modal, Textarea } from "@boilerplate/ui-common";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Employee } from "../../employees/api";
import {
  createTask,
  type Task,
  type TaskCustomField,
  type TaskInput,
  type TaskSprint,
} from "../api";
import { useAction } from "../hooks/useAction";
import { CustomFieldInput } from "./CustomFieldInput";
import { toLabels } from "./format";
import { TaskFields } from "./TaskFields";
import { TaskHintsPanel } from "./TaskHintsPanel";

/** Mounted only while open, so it always starts from a clean draft. */
export function TaskDialog(props: {
  projectId: string;
  status: TaskStatus;
  sprints: TaskSprint[];
  fields: TaskCustomField[];
  employees: Employee[];
  onClose: () => void;
  onCreated: (task: Task) => void;
}) {
  const { t } = useTranslation();
  const run = useAction();
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<TaskInput>({
    projectId: props.projectId,
    status: props.status,
    type: "task",
    priority: "medium",
  });
  const change = (patch: TaskInput) => setDraft((d) => ({ ...d, ...patch }));
  const people = props.employees.map((e) => ({ id: e.id, label: e.name }));

  async function save() {
    setBusy(true);
    await run(async () => props.onCreated(await createTask(draft)));
    setBusy(false);
  }

  return (
    <Modal
      isOpen
      onClose={props.onClose}
      title={t("tasks.newTask")}
      maxWidth="720px"
      footer={
        <>
          <Button variant="secondary" onClick={props.onClose}>
            {t("tasks.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={busy || !draft.title?.trim()}
            onClick={() => void save()}
          >
            {t("tasks.save")}
          </Button>
        </>
      }
    >
      <Input
        label={t("tasks.fields.title")}
        maxLength={TASK_LIMITS.titleLength}
        onChange={(event) => change({ title: event.target.value })}
      />
      <TaskHintsPanel
        projectId={props.projectId}
        title={draft.title ?? ""}
        people={people}
        assigneeIds={draft.assigneeIds ?? []}
        onUse={change}
      />
      <Textarea
        label={t("tasks.fields.description")}
        maxLength={TASK_LIMITS.descriptionLength}
        rows={3}
        onChange={(event) => change({ description: event.target.value })}
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <TaskFields
          value={draft}
          sprints={props.sprints}
          employees={props.employees}
          onChange={change}
        />
        {props.fields.map((field) => (
          <CustomFieldInput
            key={field.id}
            field={field}
            value={draft.customFields?.[field.fieldKey] ?? ""}
            onCommit={(value) =>
              change({
                customFields: {
                  ...draft.customFields,
                  [field.fieldKey]: value,
                },
              })
            }
          />
        ))}
      </div>
      <Input
        label={t("tasks.fields.labels")}
        onChange={(event) => change({ labels: toLabels(event.target.value) })}
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <PeoplePicker
          title={t("tasks.fields.assignees")}
          options={people}
          selected={draft.assigneeIds ?? []}
          onChange={(assigneeIds) => change({ assigneeIds })}
        />
        <PeoplePicker
          title={t("tasks.fields.watchers")}
          options={people}
          selected={draft.watcherIds ?? []}
          onChange={(watcherIds) => change({ watcherIds })}
        />
      </div>
    </Modal>
  );
}
