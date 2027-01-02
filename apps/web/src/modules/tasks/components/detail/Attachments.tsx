import { useConfirm } from "../../hooks/useConfirm";
import { useBusy } from "../../hooks/useBusy";
import { TASK_LIMITS, taskPreviewKind } from "@boilerplate/contracts";
import { useState } from "react";
import { AttachmentPreview } from "./AttachmentPreview";
import { Eye, Paperclip, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  addAttachment,
  deleteAttachment,
  downloadAttachment,
  type TaskAttachment,
  type TaskDetail,
} from "../../api";
import { useAction } from "../../hooks/useAction";
import { saveBlob } from "../format";

export function Attachments({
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
  const [preview, setPreview] = useState<TaskAttachment | null>(null);

  return (
    <section className="flex flex-col gap-2">
      <h2>{t("tasks.detail.attachments")}</h2>
      {dialog}
      {task.attachments.map((file) => (
        <p key={file.id} className="flex items-center gap-2">
          <Paperclip size={13} aria-hidden="true" />
          <button
            type="button"
            onClick={() =>
              void run(async () =>
                saveBlob(await downloadAttachment(task.id, file.id), file.fileName),
              )
            }
          >
            {file.fileName}
          </button>
          <small>{Math.ceil(file.sizeBytes / 1024)} KB</small>
          {taskPreviewKind(file.contentType) && (
            <button
              type="button"
              aria-label={`${t("tasks.detail.preview")}: ${file.fileName}`}
              onClick={() => setPreview(file)}
            >
              <Eye size={13} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            aria-label={t("tasks.delete")}
            onClick={() =>
              ask(t("tasks.confirm.item", { name: file.fileName }), () =>
                run(() => deleteAttachment(task.id, file.id)).then(reload),
              )
            }
          >
            <X size={13} aria-hidden="true" />
          </button>
        </p>
      ))}
      {preview && (
        <AttachmentPreview
          taskId={task.id}
          file={preview}
          onClose={() => setPreview(null)}
        />
      )}
      <label className="text-sm">
        {t("tasks.detail.attach", { mb: TASK_LIMITS.attachmentBytes / 1024 / 1024 })}{" "}
        <input
          type="file"
          disabled={busy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file)
              void once(() =>
                run(() => addAttachment(task.id, file)).then(reload),
              );
          }}
        />
      </label>
    </section>
  );
}
