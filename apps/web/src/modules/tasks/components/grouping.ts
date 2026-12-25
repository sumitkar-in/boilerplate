import type { TaskGroupBy } from "@boilerplate/contracts";
import { useContext } from "react";
import { useTranslation } from "react-i18next";
import type { Employee } from "../../employees/api";
import type { Task } from "../api";
import { GroupingsContext } from "../hooks/useGroupings";

/** The name of the group a task falls in, for swimlanes and the list's group column. */
export function useGroupName(
  groupBy: TaskGroupBy,
  employeeById: Map<string, Employee>,
) {
  const { t } = useTranslation();
  const groupings = useContext(GroupingsContext);
  return (task: Task) => {
    if (groupBy === "primaryAssigneeId")
      return (
        employeeById.get(task.primaryAssigneeId ?? "")?.name ??
        t("tasks.unassigned")
      );
    if (groupBy === "priority") return t(`tasks.priority.${task.priority}`);
    if (groupBy === "type") return t(`tasks.type.${task.type}`);
    if (groupBy === "sectionId")
      return (
        groupings.find((g) => g.id === task.sectionId)?.name ?? t("tasks.none")
      );
    return "";
  };
}
