import type { TaskGroupBy } from "@boilerplate/contracts";
import { useContext } from "react";
import { useGroupName } from "./grouping";
import { StatusesContext } from "../hooks/useStatuses";
import {
  AdvancedDataTable,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Employee } from "../../employees/api";
import type { Task } from "../api";
import { useMayChange } from "../hooks/useMayChange";
import type { useTaskList } from "../hooks/useTaskList";
import { formatDate } from "./format";

export function ListView({
  list,
  employeeById,
  onOpen,
  onDelete,
  groupBy = "none",
}: {
  list: ReturnType<typeof useTaskList>;
  employeeById: Map<string, Employee>;
  onOpen: (task: Task) => void;
  onDelete: (task: Task) => void;
  groupBy?: TaskGroupBy;
}) {
  const groupName = useGroupName(groupBy, employeeById);
  const { t } = useTranslation();
  const statuses = useContext(StatusesContext);
  const mayChange = useMayChange();
  const { table, selected, setSelected } = list;
  const text = (
    key: keyof Task,
    render: (task: Task) => string,
  ): AdvancedTableColumn<Task> => ({
    key,
    title: t(`tasks.fields.${key}`),
    render,
    getValue: render,
    sortable: true,
    filterable: false,
  });

  const columns: AdvancedTableColumn<Task>[] = [
    {
      key: "select",
      title: "",
      isAction: true,
      render: (task) =>
        mayChange(task.projectId) && (
          <input
            type="checkbox"
            aria-label={task.taskKey}
            checked={selected.includes(task.id)}
            onChange={(event) =>
              setSelected(
                event.target.checked
                  ? [...selected, task.id]
                  : selected.filter((id) => id !== task.id),
              )
            }
          />
        ),
    },
    ...(groupBy === "none"
      ? []
      : [{ key: "group", title: t("tasks.groupBy.title"), render: groupName }]),
    {
      ...text("taskKey", (task) => task.taskKey),
      render: (task) => (
        <button type="button" onClick={() => onOpen(task)}>
          {task.taskKey}
        </button>
      ),
    },
    text("title", (task) => task.title),
    text(
      "status",
      (task) =>
        statuses.find((s) => s.key === task.status)?.name ??
        task.status.replaceAll("_", " "),
    ),
    text("priority", (task) => t(`tasks.priority.${task.priority}`)),
    {
      ...text("primaryAssigneeId", (task) =>
        task.primaryAssigneeId
          ? (employeeById.get(task.primaryAssigneeId)?.name ??
            t("tasks.unknownPerson"))
          : t("tasks.unassigned"),
      ),
      sortable: false,
    },
    text("dueDate", (task) => formatDate(task.dueDate)),
    {
      key: "actions",
      title: "",
      isAction: true,
      render: (task) =>
        mayChange(task.projectId) && (
          <button
            type="button"
            aria-label={t("tasks.delete")}
            onClick={() => onDelete(task)}
          >
            <Trash2 size={14} aria-hidden="true" />
          </button>
        ),
    },
  ];

  return (
    <AdvancedDataTable<Task>
      data={list.rows ?? []}
      columns={columns}
      rowKey={(task) => task.id}
      isLoading={list.rows === null}
      emptyMessage={t("tasks.empty")}
      enableGlobalSearch={false}
      sort={table.sort}
      onSortChange={table.onSortChange}
      pagination={{
        page: table.page,
        pageSize: table.pageSize,
        total: list.total,
        onPageChange: table.setPage,
        onPageSizeChange: table.setPageSize,
      }}
    />
  );
}
