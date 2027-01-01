import { MultiSelectList } from "@boilerplate/ui-common";
import { useTranslation } from "react-i18next";
import type { Employee } from "../../../employees/api";
import type { TaskDetail, TaskInput, TaskSprint } from "../../api";
import { CustomFieldInput } from "../CustomFieldInput";
import { useDraftSave } from "../../hooks/useDraftSave";
import { formatDateTime, toLabels } from "../format";
import { SavedInput } from "../SavedInput";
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
  onChange: (patch: TaskInput) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const [assigneeIds, setAssignees] = useDraftSave(task.assigneeIds, (ids) =>
    onChange({ assigneeIds: ids }),
  );
  const [watcherIds, setWatchers] = useDraftSave(task.watcherIds, (ids) =>
    onChange({ watcherIds: ids }),
  );
  const people = employees.map((e) => ({ id: e.id, label: e.name }));
  return (
    <aside className="flex flex-col gap-2">
      <TaskFields
        value={task}
        sprints={sprints}
        employees={employees}
        onChange={onChange}
      />
      <SavedInput
        label={t("tasks.fields.labels")}
        value={task.labels.join(", ")}
        onCommit={(text) => onChange({ labels: toLabels(text) })}
      />
      <MultiSelectList
        title={t("tasks.fields.assignees")}
        options={people}
        selected={assigneeIds}
        onChange={setAssignees}
      />
      <MultiSelectList
        title={t("tasks.fields.watchers")}
        options={people}
        selected={watcherIds}
        onChange={setWatchers}
      />
      {task.customFieldDefinitions.map((field) => (
        <CustomFieldInput
          key={field.id}
          field={field}
          value={task.customFields[field.fieldKey] ?? ""}
          onCommit={(value) =>
            onChange({ customFields: { [field.fieldKey]: value } })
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
