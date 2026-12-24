import { TASK_LIMITS } from "@boilerplate/contracts";
import { Button, MultiSelectList, Textarea } from "@boilerplate/ui-common";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Employee } from "../../../employees/api";
import {
  addComment,
  deleteComment,
  updateComment,
  type TaskDetail,
} from "../../api";
import { useAction } from "../../hooks/useAction";
import { CommentItem } from "./CommentItem";

export function Comments({
  task,
  employees,
  reload,
}: {
  task: TaskDetail;
  employees: Employee[];
  reload: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const run = useAction();
  const [body, setBody] = useState("");
  const [mentions, setMentions] = useState<string[]>([]);
  const act = async (action: () => Promise<unknown>) => {
    const ok = await run(action);
    if (ok) await reload();
    return ok;
  };

  return (
    <section className="flex flex-col gap-2">
      <h2>{t("tasks.detail.comments")}</h2>
      {task.comments.map((comment) => (
        <CommentItem
          key={comment.id}
          comment={comment}
          own={comment.authorUserId === task.currentUserId}
          onSave={(next) => act(() => updateComment(task.id, comment.id, next))}
          onDelete={() => void act(() => deleteComment(task.id, comment.id))}
        />
      ))}
      <Textarea
        label={t("tasks.detail.addComment")}
        rows={3}
        maxLength={TASK_LIMITS.commentLength}
        value={body}
        onChange={(event) => setBody(event.target.value)}
      />
      <MultiSelectList
        title={t("tasks.detail.mention")}
        options={employees.map((e) => ({ id: e.id, label: e.name }))}
        selected={mentions}
        onChange={setMentions}
      />
      <Button
        variant="primary"
        size="sm"
        disabled={!body.trim()}
        onClick={() =>
          void act(() => addComment(task.id, body, mentions)).then((ok) => {
            if (!ok) return;
            setBody("");
            setMentions([]);
          })
        }
      >
        {t("tasks.detail.comment")}
      </Button>
      <h2>{t("tasks.detail.history")}</h2>
      {task.activity.map((entry) => (
        <p key={entry.id} className="text-sm">
          <strong>{entry.actorName ?? t("tasks.detail.system")}</strong>{" "}
          {entry.message}{" "}
          <small>{new Date(entry.createdAt).toLocaleString()}</small>
        </p>
      ))}
    </section>
  );
}
