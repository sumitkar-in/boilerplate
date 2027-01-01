import { useBusy } from "../../hooks/useBusy";
import { Button, Input } from "@boilerplate/ui-common";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  addChecklistItem,
  removeChecklistItem,
  setChecklistItem,
  type TaskDetail,
} from "../../api";
import { useAction } from "../../hooks/useAction";

export function Checklist({
  task,
  reload,
}: {
  task: TaskDetail;
  reload: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const run = useAction();
  const { busy, once } = useBusy();
  const [title, setTitle] = useState("");
  const done = task.checklist.filter((i) => i.done).length;
  const act = async (work: () => Promise<unknown>) => {
    if (await run(work)) await reload();
  };
  const add = () =>
    void once(() =>
      act(async () => {
        await addChecklistItem(task.id, title.trim());
        setTitle("");
      }),
    );

  return (
    <section aria-label={t("tasks.checklist.title")}>
      <h3>
        {t("tasks.checklist.title")}
        {task.checklist.length > 0 && ` ${done}/${task.checklist.length}`}
      </h3>
      {task.checklist.map((item) => (
        <div key={item.id} className="flex items-center gap-2 text-sm">
          <label className="flex flex-1 items-center gap-2">
            <input
              type="checkbox"
              checked={item.done}
              onChange={(e) =>
                void act(() =>
                  setChecklistItem(task.id, item.id, e.target.checked),
                )
              }
            />
            <span className={item.done ? "line-through opacity-60" : ""}>
              {item.title}
            </span>
          </label>
          <Button
            variant="ghost"
            size="sm"
            aria-label={t("tasks.delete")}
            onClick={() =>
              void act(() => removeChecklistItem(task.id, item.id))
            }
          >
            <Trash2 size={13} aria-hidden="true" />
          </Button>
        </div>
      ))}
      <div className="flex items-end gap-2">
        <Input
          label={t("tasks.checklist.item")}
          value={title}
          maxLength={255}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && title.trim() && add()}
        />
        <Button
          variant="outline"
          size="sm"
          disabled={busy || !title.trim()}
          onClick={add}
        >
          {t("tasks.add")}
        </Button>
      </div>
    </section>
  );
}
