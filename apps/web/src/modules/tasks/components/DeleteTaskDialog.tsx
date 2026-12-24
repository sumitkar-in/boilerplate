import { ConfirmDialog } from "@boilerplate/ui-common";
import { useTranslation } from "react-i18next";
import { deleteTask, type Task } from "../api";
import { useAction } from "../hooks/useAction";

export function DeleteTaskDialog({
  task,
  onClose,
  onDeleted,
}: {
  task: Pick<Task, "id" | "taskKey"> | null;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const { t } = useTranslation();
  const run = useAction();
  return (
    <ConfirmDialog
      isOpen={task !== null}
      title={t("tasks.deleteTitle")}
      message={t("tasks.deleteOne", { key: task?.taskKey })}
      confirmLabel={t("tasks.delete")}
      cancelLabel={t("tasks.cancel")}
      danger
      onCancel={onClose}
      onConfirm={() =>
        void run(() => deleteTask(task!.id), t("tasks.deleted")).then((ok) => {
          onClose();
          if (ok) onDeleted();
        })
      }
    />
  );
}
