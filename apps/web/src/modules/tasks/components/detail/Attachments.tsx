import { TASK_LIMITS } from "@boilerplate/contracts";
import { Paperclip, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  addAttachment,
  deleteAttachment,
  downloadAttachment,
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

  return (
    <section className="flex flex-col gap-2">
      <h2>{t("tasks.detail.attachments")}</h2>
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
          <button
            type="button"
            aria-label={t("tasks.delete")}
            onClick={() => void run(() => deleteAttachment(task.id, file.id)).then(reload)}
          >
            <X size={13} aria-hidden="true" />
          </button>
        </p>
      ))}
      <label className="text-sm">
        {t("tasks.detail.attach", { mb: TASK_LIMITS.attachmentBytes / 1024 / 1024 })}{" "}
        <input
          type="file"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void run(() => addAttachment(task.id, file)).then(reload);
          }}
        />
      </label>
    </section>
  );
}
