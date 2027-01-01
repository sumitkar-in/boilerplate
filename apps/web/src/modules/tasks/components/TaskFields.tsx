import { Select } from "@boilerplate/ui-common";
import { useTranslation } from "react-i18next";
import type { Employee } from "../../employees/api";
import type { TaskInput, TaskSprint } from "../api";
import { GroupingSelects } from "./GroupingSelects";
import { toDateInput } from "./format";
import { useTaskOptions } from "./options";
import { SavedInput } from "./SavedInput";

const toNumber = (value: string) => (value === "" ? null : Number(value));

/** The planning fields shared by the create dialog and the task page. */
export function TaskFields({
  value,
  sprints,
  employees,
  onChange,
}: {
  value: TaskInput;
  sprints: TaskSprint[];
  employees: Employee[];
  /** Resolves to false when a save was refused. */
  onChange: (patch: TaskInput) => unknown;
}) {
  const { t } = useTranslation();
  const options = useTaskOptions();
  const selects = [
    ["type", options.types],
    ["status", options.statuses],
    ["priority", options.priorities],
    [
      "sprintId",
      [
        { value: "", label: t("tasks.backlog") },
        ...sprints
          .filter((s) => s.status !== "closed" || s.id === value.sprintId)
          .map((s) => ({ value: s.id, label: s.name })),
      ],
    ],
    [
      "primaryAssigneeId",
      [
        { value: "", label: t("tasks.unassigned") },
        ...employees.map((e) => ({ value: e.id, label: e.name })),
      ],
    ],
    [
      "reporterId",
      [
        { value: "", label: t("tasks.unassigned") },
        ...employees.map((e) => ({ value: e.id, label: e.name })),
      ],
    ],
  ] as const;

  return (
    <>
      {selects.map(([key, list]) => (
        <Select
          key={key}
          label={t(`tasks.fields.${key}`)}
          value={value[key] ?? ""}
          options={[...list]}
          onChange={(event) =>
            onChange({ [key]: event.target.value || null } as TaskInput)
          }
        />
      ))}
      <GroupingSelects
        value={value}
        emptyLabel={t("tasks.none")}
        onChange={(patch) =>
          onChange(
            Object.fromEntries(
              Object.entries(patch).map(([key, id]) => [key, id || null]),
            ) as TaskInput,
          )
        }
      />
      {(["startDate", "dueDate"] as const).map((key) => (
        <SavedInput
          key={key}
          label={t(`tasks.fields.${key}`)}
          type="date"
          value={toDateInput(value[key])}
          onCommit={(next) => onChange({ [key]: next || null })}
        />
      ))}
      {(["storyPoints", "estimateMinutes"] as const).map((key) => (
        <SavedInput
          key={key}
          label={t(`tasks.fields.${key}`)}
          type="number"
          min={0}
          value={String(value[key] ?? "")}
          onCommit={(next) => onChange({ [key]: toNumber(next) })}
        />
      ))}
    </>
  );
}
