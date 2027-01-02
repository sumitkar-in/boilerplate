import { useBusy } from "../../hooks/useBusy";
import { TASK_LINK_TYPES, type TaskLinkType } from "@boilerplate/contracts";
import { Button, Input, Select } from "@boilerplate/ui-common";
import { X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  addLink,
  deleteLink,
  getTaskByKey,
  updateTask,
  type TaskDetail,
  type TaskSummary,
} from "../../api";
import { useAction } from "../../hooks/useAction";

const Ref = ({ task }: { task: TaskSummary }) => (
  <Link to={`/tasks/${task.taskKey}`}>
    {task.taskKey} {task.title}
  </Link>
);

/** Parent, subtasks and dependency links. Related tasks are picked by their key. */
export function Relations({
  task,
  reload,
}: {
  task: TaskDetail;
  reload: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const run = useAction();
  const { busy, once } = useBusy();
  const [key, setKey] = useState("");
  const [kind, setKind] = useState<TaskLinkType | "parent">("blocks");

  async function add() {
    const ok = await run(async () => {
      const other = await getTaskByKey(key.trim());
      if (kind === "parent") await updateTask(task.id, { parentId: other.id });
      else await addLink(task.id, other.id, kind);
    });
    if (ok) {
      setKey("");
      await reload();
    }
  }

  return (
    <section className="flex flex-col gap-2">
      <h2>{t("tasks.detail.related")}</h2>
      {task.parentId && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void run(() => updateTask(task.id, { parentId: null })).then(reload)}
        >
          {t("tasks.detail.removeParent")}
        </Button>
      )}
      {task.subtasks.map((sub) => (
        <p key={sub.id}>
          {t("tasks.detail.subtask")}: <Ref task={sub} />
        </p>
      ))}
      {task.links.map((link) => (
        <p key={link.id}>
          {t(`tasks.link.${link.type}.${link.direction}`)}: <Ref task={link.task} />{" "}
          <button
            type="button"
            aria-label={t("tasks.delete")}
            onClick={() => void run(() => deleteLink(task.id, link.id)).then(reload)}
          >
            <X size={13} aria-hidden="true" />
          </button>
        </p>
      ))}
      <div className="flex flex-wrap items-end gap-2">
        <Select
          label={t("tasks.detail.relation")}
          value={kind}
          options={[
            { value: "parent", label: t("tasks.detail.parent") },
            ...TASK_LINK_TYPES.map((value) => ({
              value,
              label: t(`tasks.link.${value}.out`),
            })),
          ]}
          onChange={(e) => setKind(e.target.value as TaskLinkType | "parent")}
        />
        <Input
          label={t("tasks.fields.taskKey")}
          value={key}
          onChange={(e) => setKey(e.target.value)}
        />
        <Button
          variant="outline"
          disabled={busy || !key.trim()}
          onClick={() => void once(() => add())}
        >
          {t("tasks.add")}
        </Button>
      </div>
    </section>
  );
}
