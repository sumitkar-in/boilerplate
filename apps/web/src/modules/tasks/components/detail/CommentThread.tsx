import { useConfirm } from "../../hooks/useConfirm";
import { useBusy } from "../../hooks/useBusy";
import { TASK_LIMITS } from "@boilerplate/contracts";
import { Button, Textarea } from "@boilerplate/ui-common";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  addComment,
  deleteComment,
  setReaction,
  updateComment,
  type TaskComment,
  type TaskDetail,
} from "../../api";
import { CommentItem } from "./CommentItem";
import { Reactions } from "./Reactions";

export function CommentThread({
  task,
  root,
  replies,
  canReact,
  act,
}: {
  task: TaskDetail;
  root: TaskComment;
  replies: TaskComment[];
  canReact: boolean;
  act: (work: () => Promise<unknown>) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const [reply, setReply] = useState<string | null>(null);
  const { ask, dialog } = useConfirm();
  const { busy, once } = useBusy();
  const item = (comment: TaskComment) => (
    <CommentItem
      key={comment.id}
      comment={comment}
      own={comment.authorUserId === task.currentUserId}
      onSave={(next) => act(() => updateComment(task.id, comment.id, next))}
      onDelete={() =>
        ask(t("tasks.confirm.comment"), () =>
          act(() => deleteComment(task.id, comment.id)),
        )
      }
    >
      {canReact && (
        <Reactions
          reactions={comment.reactions}
          onToggle={(kind, on) =>
            void act(() => setReaction(task.id, comment.id, kind, on))
          }
        />
      )}
    </CommentItem>
  );

  return (
    <div className="flex flex-col gap-2">
      {item(root)}
      {dialog}
      <div className="ml-6 flex flex-col gap-2">
        {replies.map(item)}
        {task.access !== "view" &&
          (reply === null ? (
            <Button variant="ghost" size="sm" onClick={() => setReply("")}>
              {t("tasks.detail.reply")}
            </Button>
          ) : (
            <>
              <Textarea
                label={t("tasks.detail.reply")}
                rows={2}
                maxLength={TASK_LIMITS.commentLength}
                value={reply}
                onChange={(event) => setReply(event.target.value)}
              />
              <Button
                variant="primary"
                size="sm"
                disabled={busy || !reply.trim()}
                onClick={() =>
                  void once(() =>
                    act(() => addComment(task.id, reply, [], root.id)).then(
                      (ok) => ok && setReply(null),
                    ),
                  )
                }
              >
                {t("tasks.detail.comment")}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setReply(null)}>
                {t("tasks.cancel")}
              </Button>
            </>
          ))}
      </div>
    </div>
  );
}
