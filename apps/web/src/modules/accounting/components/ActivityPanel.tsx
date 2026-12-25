import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { COMMENT_MAX_CHARS, type AttachmentSubject } from "@boilerplate/contracts";
import { Button, useAccess, useAsyncData, useToast } from "@boilerplate/ui-common";
import { addComment, listActivity } from "../api/activity";

type Props = { subjectType: AttachmentSubject; subjectId: string };

/** What happened to a voucher or draft, oldest first, with a box to add a comment. */
export function ActivityPanel({ subjectType, subjectId }: Props) {
  const { t, i18n } = useTranslation();
  const { showToast } = useToast();
  const { canWrite } = useAccess();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(
    () => listActivity(subjectType, subjectId),
    [subjectType, subjectId],
  );
  const { data, reload } = useAsyncData(load, t("accounting.loadFailed"));

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    try {
      await addComment(subjectType, subjectId, body);
      setBody("");
      await reload();
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : t("accounting.activity.failed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">{t("accounting.activity.title")}</h3>
      <ol className="flex flex-col gap-2">
        {data?.map((entry, index) => (
          <li key={index} className="text-sm">
            <span className="text-[var(--text-muted)]">
              {new Date(entry.at).toLocaleString(i18n.language)}
              {entry.actorName ? ` · ${entry.actorName}` : ""}
              {" · "}
              {t(`accounting.activity.type.${entry.type.replace(":", "_")}`)}
            </span>
            {entry.text && <p className="whitespace-pre-wrap">{entry.text}</p>}
          </li>
        ))}
      </ol>
      {canWrite && (
        <form className="flex items-end gap-2" onSubmit={(e) => void send(e)}>
          <textarea
            className="ui-input flex-1 text-sm"
            rows={2}
            maxLength={COMMENT_MAX_CHARS}
            aria-label={t("accounting.activity.comment")}
            placeholder={t("accounting.activity.comment")}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <Button type="submit" size="sm" disabled={busy || !body.trim()}>
            {t("accounting.activity.add")}
          </Button>
        </form>
      )}
    </div>
  );
}
