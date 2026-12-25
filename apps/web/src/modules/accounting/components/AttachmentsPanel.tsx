import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Download, Trash2 } from "lucide-react";
import type { AttachmentSubject } from "@boilerplate/contracts";
import {
  Button,
  FileUpload,
  useAccess,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import {
  addAttachment,
  fetchAttachment,
  listAttachments,
  removeAttachment,
  type Attachment,
} from "../api/drafts";
import { saveBlob } from "../api/exports";

type Props = {
  subjectType: AttachmentSubject;
  subjectId: string;
  canAdd?: boolean;
  /** Only an editable draft lets files be removed; the server enforces it. */
  canRemove?: boolean;
};

/** Supporting documents of a voucher or a draft. */
export function AttachmentsPanel(p: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { canWrite } = useAccess();
  const load = useCallback(
    () => listAttachments(p.subjectType, p.subjectId),
    [p.subjectType, p.subjectId],
  );
  const { data, reload } = useAsyncData(load, t("accounting.loadFailed"));

  async function run(work: () => Promise<unknown>) {
    try {
      await work();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.attachments.failed"),
        "error",
      );
    }
  }
  const download = (a: Attachment) =>
    run(async () => saveBlob(await fetchAttachment(a.id), a.fileName));
  const add = (file: File | null) =>
    file &&
    run(async () => {
      await addAttachment(p.subjectType, p.subjectId, file);
      await reload();
    });
  const remove = (id: string) =>
    run(async () => {
      await removeAttachment(id);
      await reload();
    });

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">
        {t("accounting.attachments.title")}
      </h3>
      {data?.length === 0 && (
        <p className="text-sm text-[var(--text-muted)]">
          {t("accounting.attachments.empty")}
        </p>
      )}
      <ul className="flex flex-col gap-1">
        {data?.map((a) => (
          <li key={a.id} className="flex items-center gap-2 text-sm">
            <span className="truncate flex-1">{a.fileName}</span>
            <Button
              size="sm"
              variant="ghost"
              aria-label={t("accounting.attachments.download")}
              onClick={() => void download(a)}
            >
              <Download size={14} aria-hidden="true" />
            </Button>
            {p.canRemove && canWrite && (
              <Button
                size="sm"
                variant="ghost"
                aria-label={t("accounting.attachments.remove")}
                onClick={() => void remove(a.id)}
              >
                <Trash2 size={14} aria-hidden="true" />
              </Button>
            )}
          </li>
        ))}
      </ul>
      {p.canAdd && canWrite && (
        <FileUpload
          accept={["application/pdf", "image/png", "image/jpeg"]}
          dropLabel={t("accounting.attachments.add")}
          onFileSelect={(file) => void add(file)}
          onValidationError={(reason) =>
            showToast(t(`accounting.attachments.invalid.${reason}`), "error")
          }
        />
      )}
    </div>
  );
}
