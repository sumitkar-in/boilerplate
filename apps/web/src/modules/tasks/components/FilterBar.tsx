import { TASK_INPUT_LIMITS } from "@boilerplate/contracts";
import { PeoplePicker } from "./PeoplePicker";
import { Button, Input, Select } from "@boilerplate/ui-common";
import { useTranslation } from "react-i18next";
import type { Employee } from "../../employees/api";
import type { Filters, FilterState } from "../hooks/useFilters";
import { GroupingSelects } from "./GroupingSelects";
import { useTaskOptions } from "./options";

export function FilterBar({
  state,
  employees,
}: {
  state: FilterState;
  employees: Employee[];
}) {
  const { t } = useTranslation();
  const options = useTaskOptions();
  const { filters, change } = state;
  const any = { value: "", label: t("tasks.any") };
  const selects = [
    ["status", options.statuses],
    ["type", options.types],
    ["priority", options.priorities],
  ] as const;

  return (
    <div className="flex flex-wrap items-end gap-3">
      <Input
        label={t("tasks.search")}
        maxLength={TASK_INPUT_LIMITS.search}
        data-task-search
        value={filters.search}
        onChange={(event) => change({ search: event.target.value })}
      />
      {selects.map(([key, list]) => (
        <Select
          key={key}
          label={t(`tasks.fields.${key}`)}
          value={filters[key]}
          options={[any, ...list]}
          onChange={(event) =>
            change({ [key]: event.target.value } as Partial<Filters>)
          }
        />
      ))}
      <GroupingSelects
        value={filters}
        emptyLabel={t("tasks.any")}
        onChange={change}
      />
      <PeoplePicker
        title={t("tasks.fields.assignees")}
        options={employees.map((e) => ({ id: e.id, label: e.name }))}
        selected={filters.assigneeIds}
        onChange={(assigneeIds) => change({ assigneeIds })}
      />
      {(["mine", "overdue", "archived"] as const).map((key) => (
        <label key={key} className="flex items-center gap-1 text-sm">
          <input
            type="checkbox"
            checked={filters[key]}
            onChange={(event) => change({ [key]: event.target.checked })}
          />
          {t(`tasks.${key}`)}
        </label>
      ))}
      {state.active && (
        <Button variant="ghost" size="sm" onClick={state.clear}>
          {t("tasks.clearFilters")}
        </Button>
      )}
    </div>
  );
}
