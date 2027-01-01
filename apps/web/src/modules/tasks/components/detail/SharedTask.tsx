import { useConfirm } from "../../hooks/useConfirm";
import { useBusy } from "../../hooks/useBusy";
import { Markdown } from "./Markdown";
import { TASK_LIMITS } from "@boilerplate/contracts";
import { Button, Textarea } from "@boilerplate/ui-common";
import { Paperclip } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  addComment,
  deleteComment,
  downloadAttachment,
  updateComment,
  type TaskDetail,
} from "../../api";
import { useAction } from "../../hooks/useAction";
import { saveBlob } from "../format";
import { CommentItem } from "./CommentItem";

/** A task you may read, and perhaps comment on, but not change. */
export function SharedTask({
  task,
  reload,
}: {
  task: TaskDetail;
  reload: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const run = useAction();
  const { ask, dialog } = useConfirm();
  const { busy, once } = useBusy();
  const [body, setBody] = useState("");
  const canComment = task.access === "comment";
  const act = async (work: () => Promise<unknown>) => {
    const ok = await run(work);
    if (ok) await reload();
    return ok;
  };
  return (
    <section className="task-detail-page" aria-label={task.taskKey}>
      <Link to="/tasks">{t("tasks.detail.back")}</Link>
      {dialog}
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
        {task.description && (
          <Markdown source={task.description} />
        )}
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
        <section aria-label={t("tasks.detail.comments")}>
          <h2>{t("tasks.detail.comments")}</h2>
          {task.comments.map((comment) => (
            <CommentItem
              key={comment.id}
              comment={comment}
              own={canComment && comment.authorUserId === task.currentUserId}
              onSave={(next) =>
                act(() => updateComment(task.id, comment.id, next))
              }
              onDelete={() =>
                ask(t("tasks.confirm.comment"), () =>
                  act(() => deleteComment(task.id, comment.id)),
                )
              }
            />
          ))}
          {canComment && (
            <>
              <Textarea
                label={t("tasks.detail.addComment")}
                rows={3}
                maxLength={TASK_LIMITS.commentLength}
                value={body}
                onChange={(event) => setBody(event.target.value)}
              />
              <Button
                variant="primary"
                size="sm"
                disabled={busy || !body.trim()}
                onClick={() =>
                  void once(() =>
                    act(() => addComment(task.id, body, [])).then(
                      (ok) => ok && setBody(""),
                    ),
                  )
                }
              >
                {t("tasks.detail.comment")}
              </Button>
            </>
          )}
        </section>
      </main>
    </section>
  );
}
