import { useBusy } from "../../hooks/useBusy";
import { useConfirm } from "../../hooks/useConfirm";
import { Button } from "@boilerplate/ui-common";
import { History, Pencil, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  listRuleRuns,
  listRules,
  removeRule,
  saveRule,
  type TaskRule,
  type TaskRuleInput,
  type TaskRuleRun,
} from "../../api";
import { useAction } from "../../hooks/useAction";
import { useStatuses } from "../../hooks/useStatuses";
import { RuleForm } from "./RuleForm";
import { RuleRuns } from "./RuleRuns";

const BLANK: TaskRuleInput = {
  name: "",
  trigger: "created",
  conditions: {},
  actions: [{ type: "set_priority", priority: "high" }],
  enabled: true,
};

const toInput = (rule: TaskRule): TaskRuleInput => ({
  name: rule.name,
  trigger: rule.trigger,
  triggerStatus: rule.triggerStatus ?? undefined,
  triggerHours: rule.triggerHours ?? undefined,
  conditions: rule.conditions,
  actions: rule.actions,
  enabled: rule.enabled,
});

export function RulesEditor({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const run = useAction();
  const { once } = useBusy();
  const { ask, dialog } = useConfirm();
  const { statuses } = useStatuses(projectId);
  const [rows, setRows] = useState<TaskRule[]>([]);
  const [editing, setEditing] = useState<TaskRule | "new" | null>(null);
  const [history, setHistory] = useState<{ of: string; rows: TaskRuleRun[] }>();
  const reload = useCallback(async () => {
    await run(async () => setRows(await listRules(projectId)));
  }, [projectId, run]);

  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload]);

  const act = async (work: () => Promise<unknown>) => {
    if (!(await run(work))) return;
    setEditing(null);
    await reload();
  };
  const show = (id: string) =>
    void run(async () => setHistory({ of: id, rows: await listRuleRuns(id) }));

  return (
    <section aria-label={t("tasks.rules.title")} className="flex flex-col gap-2">
      <h3>{t("tasks.rules.title")}</h3>
      {dialog}
      {rows.map((row) => (
        <div key={row.id} className="flex flex-col gap-1 text-sm">
          <div className="flex items-center gap-2">
            <label className="checkbox-row flex-1">
              <input
                type="checkbox"
                checked={row.enabled}
                onChange={(e) =>
                  void act(() =>
                    saveRule(projectId, row.id, {
                      ...toInput(row),
                      enabled: e.target.checked,
                    }),
                  )
                }
              />
              {row.name} · {t(`tasks.rules.triggers.${row.trigger}`)}
            </label>
            {(
              [
                ["history", History, () => show(row.id)],
                ["edit", Pencil, () => setEditing(row)],
                [
                  "remove",
                  Trash2,
                  () =>
                    ask(t("tasks.confirm.item", { name: row.name }), () =>
                      act(() => removeRule(row.id)),
                    ),
                ],
              ] as const
            ).map(([name, Icon, onClick]) => (
              <Button
                key={name}
                variant="ghost"
                size="sm"
                aria-label={`${t(`tasks.rules.${name}`)}: ${row.name}`}
                onClick={onClick}
              >
                <Icon size={13} aria-hidden="true" />
              </Button>
            ))}
          </div>
          {history?.of === row.id && <RuleRuns rows={history.rows} />}
        </div>
      ))}
      {editing ? (
        <RuleForm
          key={editing === "new" ? "new" : editing.id}
          initial={editing === "new" ? BLANK : toInput(editing)}
          statuses={statuses}
          onCancel={() => setEditing(null)}
          onSave={(input) =>
            void once(() =>
              act(() =>
                saveRule(
                  projectId,
                  editing === "new" ? undefined : editing.id,
                  input,
                ),
              ),
            )
          }
        />
      ) : (
        <Button variant="outline" size="sm" onClick={() => setEditing("new")}>
          <Plus size={13} aria-hidden="true" /> {t("tasks.rules.add")}
        </Button>
      )}
    </section>
  );
}
