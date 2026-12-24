import { Input, MultiSelectList } from "@boilerplate/ui-common";
import { useTranslation } from "react-i18next";
import type { Employee } from "../../../employees/api";
import type { TaskDetail, TaskInput, TaskSprint } from "../../api";
import { CustomFieldInput } from "../CustomFieldInput";
import { formatDateTime } from "../format";
import { TaskFields } from "../TaskFields";

export function Sidebar({
  task,
  sprints,
  employees,
  onChange,
}: {
  task: TaskDetail;
  sprints: TaskSprint[];
  employees: Employee[];
  onChange: (patch: TaskInput) => void;
}) {
  const { t } = useTranslation();
  const people = employees.map((e) => ({ id: e.id, label: e.name }));
  return (
    <aside className="flex flex-col gap-2">
      <TaskFields value={task} sprints={sprints} employees={employees} onChange={onChange} />
      <Input
        key={task.labels.join()}
        label={t("tasks.fields.labels")}
        defaultValue={task.labels.join(", ")}
        onBlur={(event) => {
          const labels = event.target.value.split(",").map((l) => l.trim()).filter(Boolean);
          if (labels.join() !== task.labels.join()) onChange({ labels });
        }}
      />
      <MultiSelectList
        title={t("tasks.fields.assignees")}
        options={people}
        selected={task.assigneeIds}
        onChange={(assigneeIds) => onChange({ assigneeIds })}
      />
      <MultiSelectList
        title={t("tasks.fields.watchers")}
        options={people}
        selected={task.watcherIds}
        onChange={(watcherIds) => onChange({ watcherIds })}
      />
      {task.customFieldDefinitions.map((field) => (
        <CustomFieldInput
          key={field.id}
          field={field}
          value={task.customFields[field.fieldKey] ?? ""}
          onCommit={(value) =>
            onChange({ customFields: { ...task.customFields, [field.fieldKey]: value } })
          }
        />
      ))}
      <small>
        {t("tasks.detail.created")} {formatDateTime(task.createdAt)} ·{" "}
        {t("tasks.detail.updated")} {formatDateTime(task.updatedAt)}
      </small>
    </aside>
  );
}
