import { useBusy } from "../../hooks/useBusy";
import { TASK_LIMITS } from "@boilerplate/contracts";
import { Button, Textarea } from "@boilerplate/ui-common";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { TaskComment } from "../../api";
import { formatDateTime } from "../format";

export function CommentItem({
  comment,
  own,
  onSave,
  onDelete,
  children,
}: {
  comment: TaskComment;
  own: boolean;
  onSave: (body: string) => Promise<boolean>;
  onDelete: () => void;
  /** Reply and reaction controls. */
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<string | null>(null);
  const { busy, once } = useBusy();

  return (
    <article className="rounded-md border border-[var(--border)] p-2">
      <small>
        <strong>{comment.authorName ?? t("tasks.detail.system")}</strong>{" "}
        {formatDateTime(comment.createdAt)}
      </small>
      {draft === null ? (
        <p className="whitespace-pre-wrap">{comment.body}</p>
      ) : (
        <Textarea
          aria-label={t("tasks.edit")}
          rows={3}
          maxLength={TASK_LIMITS.commentLength}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
      )}
      {own && draft === null && (
        <>
          <Button variant="ghost" size="sm" onClick={() => setDraft(comment.body)}>
            {t("tasks.edit")}
          </Button>
          <Button variant="ghost" size="sm" onClick={onDelete}>
            {t("tasks.delete")}
          </Button>
        </>
      )}
      {draft !== null && (
        <>
          <Button
            variant="primary"
            size="sm"
            disabled={busy || !draft.trim()}
            onClick={() =>
              void once(() => onSave(draft).then((ok) => ok && setDraft(null)))
            }
          >
            {t("tasks.save")}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setDraft(null)}>
            {t("tasks.cancel")}
          </Button>
        </>
      )}
      {draft === null && children}
    </article>
  );
}
