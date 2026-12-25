import { useTranslation } from "react-i18next";
import { Download } from "lucide-react";
import { Button, useAsyncData, useToast } from "@boilerplate/ui-common";
import { downloadMyDocument, myDocuments, uploadMyDocument } from "../api/me";
import type { HrDocument } from "../api/documents";
import { saveFile } from "../download";
import { DocumentUploadForm } from "./DocumentUploadForm";

export function MyDocumentsSection() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { data, reload } = useAsyncData(myDocuments, t("people.loadFailed"));

  async function save(doc: HrDocument) {
    try {
      saveFile(await downloadMyDocument(doc.id), doc.fileName);
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("people.loadFailed"),
        "error",
      );
    }
  }

  return (
    <div className="mb-4">
      <h3>{t("people.documents.title")}</h3>
      <DocumentUploadForm
        upload={uploadMyDocument}
        onDone={() => void reload()}
      />
      {data?.length === 0 && <p>{t("ess.documents.none")}</p>}
      <ul>
        {data?.map((doc) => (
          <li key={doc.id} className="flex items-center gap-2">
            <span>
              {doc.title} · {t(`people.documents.categories.${doc.category}`)}
            </span>
            <Button
              size="sm"
              variant="ghost"
              aria-label={t("people.documents.download")}
              onClick={() => void save(doc)}
            >
              <Download size={14} aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
