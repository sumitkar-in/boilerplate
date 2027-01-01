import { useBusy } from "../../hooks/useBusy";
import { useConfirm } from "../../hooks/useConfirm";
import {
  TASK_DATED_GROUPINGS,
  TASK_GROUPING_KINDS,
  type TaskGroupingKind,
} from "@boilerplate/contracts";
import { Button, Input, Select } from "@boilerplate/ui-common";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { createGrouping, removeGrouping, updateGrouping } from "../../api";
import { useAction } from "../../hooks/useAction";
import { useGroupings } from "../../hooks/useGroupings";

/** Sections, components, categories, milestones and releases, with their progress. */
export function GroupingsEditor({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const run = useAction();
  const { busy, once } = useBusy();
  const { ask, dialog } = useConfirm();
  const { groupings, reload } = useGroupings(projectId);
  const [kind, setKind] = useState<TaskGroupingKind>("section");
  const [name, setName] = useState("");
  const [dueDate, setDueDate] = useState("");
  const dated = TASK_DATED_GROUPINGS.includes(kind);
  const act = async (work: () => Promise<unknown>) => {
    if (await run(work)) await reload();
  };

  return (
    <section aria-label={t("tasks.grouping.title")} className="flex flex-col gap-2">
      <h3>{t("tasks.grouping.title")}</h3>
      {dialog}
      {groupings.map((group) => (
        <div key={group.id} className="flex items-center gap-2 text-sm">
          <span className="flex-1">
            {t(`tasks.grouping.kind.${group.kind}`)}: {group.name}
            {group.dueDate && ` · ${group.dueDate}`}
            {` · ${t("tasks.grouping.progress", group)}`}
          </span>
          {TASK_DATED_GROUPINGS.includes(group.kind) && (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                void act(() => updateGrouping(group.id, { done: !group.doneAt }))
              }
            >
              {t(group.doneAt ? "tasks.grouping.reopen" : "tasks.grouping.reached")}
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            aria-label={t("tasks.delete")}
            onClick={() =>
              ask(t("tasks.confirm.group", { name: group.name }), () =>
                act(() => removeGrouping(group.id)),
              )
            }
          >
            <Trash2 size={13} aria-hidden="true" />
          </Button>
        </div>
      ))}
      <div className="flex flex-wrap items-end gap-2">
        <Select
          label={t("tasks.grouping.type")}
          value={kind}
          options={TASK_GROUPING_KINDS.map((value) => ({
            value,
            label: t(`tasks.grouping.kind.${value}`),
          }))}
          onChange={(e) => setKind(e.target.value as TaskGroupingKind)}
        />
        <Input
          label={t("tasks.grouping.name")}
          value={name}
          maxLength={80}
          onChange={(e) => setName(e.target.value)}
        />
        {dated && (
          <Input
            label={t("tasks.fields.dueDate")}
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
        )}
        <Button
          variant="outline"
          size="sm"
          disabled={busy || !name.trim()}
          onClick={() =>
            void once(() =>
              act(async () => {
                await createGrouping({
                  projectId,
                  kind,
                  name: name.trim(),
                  dueDate: (dated && dueDate) || undefined,
                });
                setName("");
                setDueDate("");
              }),
            )
          }
        >
          {t("tasks.add")}
        </Button>
      </div>
    </section>
  );
}
