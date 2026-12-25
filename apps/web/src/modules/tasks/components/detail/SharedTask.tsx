import { Paperclip } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { downloadAttachment, type TaskDetail } from "../../api";
import { useAction } from "../../hooks/useAction";
import { saveBlob } from "../format";

/** A task you see only because another project shows it: to read, not to change. */
export function SharedTask({ task }: { task: TaskDetail }) {
  const { t } = useTranslation();
  const run = useAction();
  return (
    <section className="task-detail-page" aria-label={task.taskKey}>
      <Link to="/tasks">{t("tasks.detail.back")}</Link>
      <main className="task-detail-main">
        <h1>
          {task.taskKey} {task.title}
        </h1>
        <p role="note">{t("tasks.shares.readOnly")}</p>
        <p>
          {t("tasks.fields.status")}: {task.statusName}
        </p>
        {task.dueDate && (
          <p>
            {t("tasks.fields.dueDate")}: {task.dueDate.slice(0, 10)}
          </p>
        )}
        {task.description && <p>{task.description}</p>}
        {task.attachments.map((file) => (
          <button
            key={file.id}
            type="button"
            className="flex items-center gap-2"
            onClick={() =>
              void run(async () =>
                saveBlob(
                  await downloadAttachment(task.id, file.id),
                  file.fileName,
                ),
              )
            }
          >
            <Paperclip size={13} aria-hidden="true" /> {file.fileName}
          </button>
        ))}
      </main>
    </section>
  );
}
