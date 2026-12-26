import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import {
  AdvancedDataTable,
  Button,
  useAsyncData,
} from "@boilerplate/ui-common";
import { listGoals, type Goal } from "../api/performance";
import { GoalForm } from "../components/GoalForm";
import { goalColumns } from "../components/goalColumns";

/** Your own goals, or those of the people who report to you. */
export function MyGoalsPage({ view }: { view: "mine" | "team" }) {
  const { t } = useTranslation();
  const load = useCallback(() => listGoals(view), [view]);
  const { data, loading, reload } = useAsyncData(load, t("performance.failed"));
  const [adding, setAdding] = useState(false);
  return (
    <>
      <AdvancedDataTable<Goal>
        data={data ?? []}
        columns={goalColumns(t, view, () => void reload())}
        rowKey={(g) => g.id}
        isLoading={loading}
        emptyMessage={t("performance.goals.empty")}
        toolbarActions={
          <Button variant="primary" size="sm" onClick={() => setAdding(true)}>
            <Plus size={14} aria-hidden="true" />
            {t("performance.goals.add")}
          </Button>
        }
      />
      {adding && (
        <GoalForm
          view={view}
          parents={data ?? []}
          onClose={() => setAdding(false)}
          onDone={() => void reload()}
        />
      )}
    </>
  );
}
