import { TASK_GROUP_BY, type TaskGroupBy } from "@boilerplate/contracts";
import { Select } from "@boilerplate/ui-common";
import { useTranslation } from "react-i18next";
import { SavedViews } from "../../../core/components/SavedViews";
import type { Filters, FilterState } from "../hooks/useFilters";

type State = { view?: string; groupBy?: TaskGroupBy; filters?: Partial<Filters> };

/** Grouping, and the saved arrangements of view, grouping and filters. */
export function ViewBar({
  view,
  groupBy,
  filters,
  onView,
  onGroupBy,
}: {
  view: string;
  groupBy: TaskGroupBy;
  filters: FilterState;
  onView: (view: string) => void;
  onGroupBy: (groupBy: TaskGroupBy) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-end justify-between gap-2">
      <Select
        label={t("tasks.groupBy.title")}
        value={groupBy}
        options={TASK_GROUP_BY.map((value) => ({
          value,
          label: t(`tasks.groupBy.${value}`),
        }))}
        onChange={(e) => onGroupBy(e.target.value as TaskGroupBy)}
      />
      <SavedViews
        viewKey="tasks.project"
        current={{ view, groupBy, filters: filters.filters }}
        onApply={(saved) => {
          const state = saved as State;
          if (state.view) onView(state.view);
          onGroupBy(state.groupBy ?? "none");
          filters.clear();
          filters.change(state.filters ?? {});
        }}
      />
    </div>
  );
}
