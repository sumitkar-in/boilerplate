import { useBusy } from "../../hooks/useBusy";
import { useConfirm } from "../../hooks/useConfirm";
import {
  TASK_BASELINE_LIMITS,
  type TaskBaseline,
  type TaskPlan,
} from "@boilerplate/contracts";
import { Button, Input, Select } from "@boilerplate/ui-common";
import { Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { deleteBaseline, getPlan, listBaselines, saveBaseline } from "../../api";
import { useAction } from "../../hooks/useAction";
import { useLatest } from "../../hooks/useLatest";
import { useMayChange } from "../../hooks/useMayChange";
import { SlipTable } from "./SlipTable";

/** The critical path of a project, and how its dates have moved since a baseline. */
export function PlanPanel({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const run = useAction();
  const latest = useLatest();
  const { busy, once } = useBusy();
  const { ask, dialog } = useConfirm();
  const canManage = useMayChange()(projectId, "manage");
  const [plan, setPlan] = useState<TaskPlan | null>(null);
  const [baselines, setBaselines] = useState<TaskBaseline[]>([]);
  const [chosen, setChosen] = useState("");
  const [name, setName] = useState("");
  const load = useCallback(async () => {
    await latest(
      () =>
        Promise.all([
          listBaselines(projectId),
          getPlan(projectId, chosen || undefined),
        ]),
      ([kept, next]) => {
        setBaselines(kept);
        setPlan(next);
      },
    );
  }, [projectId, chosen, latest]);
  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);
  if (!plan) return null;

  return (
    <div className="flex flex-col gap-2">
      {dialog}
      <h2>{t("tasks.plan.critical", { count: plan.length })}</h2>
      {plan.cycle && <p role="alert">{t("tasks.plan.cycle")}</p>}
      {plan.truncated && <p role="alert">{t("tasks.schedule.truncated")}</p>}
      {plan.critical.length ? (
        <ol>
          {plan.critical.map((item) => (
            <li key={item.taskId}>
              <Link to={`/tasks/${item.taskKey}`}>
                {item.taskKey} {item.title}
              </Link>
            </li>
          ))}
        </ol>
      ) : (
        <p>{t("tasks.plan.none")}</p>
      )}
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void once(() =>
            run(() => saveBaseline(projectId, name)).then((ok) => {
              if (!ok) return;
              setName("");
              void load();
            }),
          );
        }}
      >
        <Select
          label={t("tasks.plan.compare")}
          value={chosen}
          options={[
            { value: "", label: t("tasks.plan.noBaseline") },
            ...baselines.map((b) => ({ value: b.id, label: b.name })),
          ]}
          onChange={(event) => setChosen(event.target.value)}
        />
        {canManage && chosen && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={t("tasks.delete")}
            onClick={() =>
              ask(
                t("tasks.confirm.item", {
                  name: baselines.find((b) => b.id === chosen)?.name,
                }),
                async () =>
                  (await run(() => deleteBaseline(projectId, chosen))) &&
                  setChosen(""),
              )
            }
          >
            <Trash2 size={14} aria-hidden="true" />
          </Button>
        )}
        {canManage && (
          <>
            <Input
              label={t("tasks.plan.name")}
              value={name}
              maxLength={TASK_BASELINE_LIMITS.name}
              onChange={(event) => setName(event.target.value)}
            />
            <Button type="submit" variant="outline" disabled={busy || !name.trim()}>
              {t("tasks.plan.save")}
            </Button>
          </>
        )}
      </form>
      {chosen && <SlipTable plan={plan} />}
    </div>
  );
}
