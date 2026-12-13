import { TaskFilterBar } from "@boilerplate/ui-common";
import type { Employee } from "../../employees/api";
import type { TaskPriority, TaskStatus, TaskType } from "../api";
import { PRIORITIES, STATUSES, TYPES } from "./taskOptions";

export function TaskFilters(props: {
  search: string;
  status: TaskStatus | "";
  type: TaskType | "";
  priority: TaskPriority | "";
  assigneeIds: string[];
  employees: Employee[];
  onSearch: (value: string) => void;
  onStatus: (value: TaskStatus | "") => void;
  onType: (value: TaskType | "") => void;
  onPriority: (value: TaskPriority | "") => void;
  onAssignees: (value: string[]) => void;
  onClear: () => void;
}) {
  return (
    <TaskFilterBar
      search={props.search}
      status={props.status}
      type={props.type}
      priority={props.priority}
      assigneeIds={props.assigneeIds}
      statusOptions={STATUSES}
      typeOptions={TYPES}
      priorityOptions={PRIORITIES}
      assigneeOptions={props.employees}
      onSearch={props.onSearch}
      onStatus={(v) => props.onStatus(v as TaskStatus | "")}
      onType={(v) => props.onType(v as TaskType | "")}
      onPriority={(v) => props.onPriority(v as TaskPriority | "")}
      onAssignees={props.onAssignees}
      onClear={props.onClear}
    />
  );
}
