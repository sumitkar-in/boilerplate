import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Download, Eye, EyeOff, Trash2 } from "lucide-react";
import {
  Button,
  useAccess,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import {
  downloadDocument,
  listDocuments,
  removeDocument,
  shareDocument,
  uploadDocument,
  type HrDocument,
} from "../api/documents";
import { saveFile } from "../download";
import { DocumentUploadForm } from "./DocumentUploadForm";

/** Hidden when the caller may not read employee documents. */
export function DocumentsSection({ employeeId }: { employeeId: string }) {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const { showToast } = useToast();
  const load = useCallback(() => listDocuments(employeeId), [employeeId]);
  const { data, reload } = useAsyncData(load, t("people.loadFailed"));
  if (!data) return null;

  async function attempt(work: () => Promise<unknown>) {
    try {
      await work();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("people.loadFailed"),
        "error",
      );
    }
  }

  async function save(doc: HrDocument) {
    saveFile(await downloadDocument(employeeId, doc.id), doc.fileName);
  }

  return (
    <div className="mb-4">
      <h3>{t("people.documents.title")}</h3>
      {canConfigure && (
        <DocumentUploadForm
          upload={(form) => uploadDocument(employeeId, form)}
          onDone={() => void reload()}
        />
      )}
      <ul>
        {data.map((doc) => (
          <li key={doc.id} className="flex items-center gap-2">
            <span>
              {[
                doc.title,
                t(`people.documents.categories.${doc.category}`),
                doc.expiresOn &&
                  `${t("people.documents.expiresOn")} ${doc.expiresOn}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
            <Button
              size="sm"
              variant="ghost"
              aria-label={t("people.documents.download")}
              onClick={() => void attempt(() => save(doc))}
            >
              <Download size={14} aria-hidden="true" />
            </Button>
            {canConfigure && (
              <Button
                size="sm"
                variant="ghost"
                title={t(
                  doc.sharedWithEmployee
                    ? "ess.documents.unshare"
                    : "ess.documents.share",
                )}
                aria-label={t(
                  doc.sharedWithEmployee
                    ? "ess.documents.unshare"
                    : "ess.documents.share",
                )}
                onClick={() =>
                  void attempt(async () => {
                    const next = !doc.sharedWithEmployee;
                    await shareDocument(employeeId, doc.id, next);
                    await reload();
                  })
                }
              >
                {doc.sharedWithEmployee ? (
                  <Eye size={14} aria-hidden="true" />
                ) : (
                  <EyeOff size={14} aria-hidden="true" />
                )}
              </Button>
            )}
            {canConfigure && (
              <Button
                size="sm"
                variant="ghost"
                aria-label={t("people.documents.remove")}
                onClick={() =>
                  void attempt(async () => {
                    await removeDocument(employeeId, doc.id);
                    await reload();
                  })
                }
              >
                <Trash2 size={14} aria-hidden="true" />
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
