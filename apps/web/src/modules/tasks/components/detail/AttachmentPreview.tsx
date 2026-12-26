import { taskPreviewKind } from "@boilerplate/contracts";
import { Modal } from "@boilerplate/ui-common";
import { useEffect, useState } from "react";
import { downloadAttachment, type TaskAttachment } from "../../api";
import { useAction } from "../../hooks/useAction";

export function AttachmentPreview({
  taskId,
  file,
  onClose,
}: {
  taskId: string;
  file: TaskAttachment;
  onClose: () => void;
}) {
  const run = useAction();
  const kind = taskPreviewKind(file.contentType);
  const [shown, setShown] = useState<{ url?: string; text?: string }>({});

  useEffect(() => {
    let url: string | undefined;
    let gone = false;
    void run(async () => {
      const blob = await downloadAttachment(taskId, file.id);
      // Typed from the list of safe kinds, so the bytes are never read as a page.
      const safe = new Blob([blob], { type: file.contentType });
      if (kind === "text") {
        const text = await safe.text();
        if (!gone) setShown({ text });
        return;
      }
      if (gone) return;
      url = URL.createObjectURL(safe);
      setShown({ url });
    });
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [taskId, file.id, file.contentType, kind, run]);

  return (
    <Modal isOpen onClose={onClose} title={file.fileName} maxWidth="900px">
      {kind === "image" && shown.url && (
        <img src={shown.url} alt={file.fileName} className="max-w-full" />
      )}
      {kind === "pdf" && shown.url && (
        <iframe src={shown.url} title={file.fileName} className="h-[70vh] w-full" />
      )}
      {kind === "text" && (
        <pre className="max-h-[70vh] overflow-auto whitespace-pre-wrap">
          {shown.text}
        </pre>
      )}
    </Modal>
  );
}
