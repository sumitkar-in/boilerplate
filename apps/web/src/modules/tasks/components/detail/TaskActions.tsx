import { useBusy } from "../../hooks/useBusy";
import { Button } from "@boilerplate/ui-common";
import { Archive, ArchiveRestore, Copy, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import {
  cloneTask,
  setTaskArchived,
  type TaskDetail,
} from "../../api";
import { useAction } from "../../hooks/useAction";

/** Copy, archive and delete. */
export function TaskActions({
  task,
  reload,
  onDelete,
}: {
  task: TaskDetail;
  reload: () => Promise<void>;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const run = useAction();
  const { busy, once } = useBusy();
  const navigate = useNavigate();
  const archived = !!task.archivedAt;
  return (
    <div className="flex shrink-0 items-center gap-2">
      <Button
        variant="outline"
        size="sm"
        disabled={busy}
        onClick={() =>
          void once(() =>
            run(async () => {
              const copy = await cloneTask(task.id);
              navigate(`/tasks/${copy.taskKey}`);
            }),
          )
        }
      >
        <Copy size={14} aria-hidden="true" /> {t("tasks.actions.clone")}
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={() =>
          void run(() => setTaskArchived(task.id, !archived)).then(reload)
        }
      >
        {archived ? (
          <ArchiveRestore size={14} aria-hidden="true" />
        ) : (
          <Archive size={14} aria-hidden="true" />
        )}{" "}
        {t(archived ? "tasks.actions.restore" : "tasks.actions.archive")}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        aria-label={t("tasks.delete")}
        onClick={onDelete}
      >
        <Trash2 size={16} aria-hidden="true" />
      </Button>
    </div>
  );
}
