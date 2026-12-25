import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  FileUpload,
  Input,
  Select,
  useToast,
} from "@boilerplate/ui-common";
import {
  HR_DOCUMENT_CATEGORIES,
  HR_DOCUMENT_MIME_TYPES,
} from "@boilerplate/contracts";
import { uploadDocument } from "../api/documents";

export function DocumentUploadForm({
  employeeId,
  onDone,
}: {
  employeeId: string;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [category, setCategory] = useState<string>("identity");
  const [title, setTitle] = useState("");
  const [expiresOn, setExpiresOn] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (!file) return;
    const form = new FormData();
    form.append("category", category);
    form.append("title", title.trim());
    if (expiresOn) form.append("expiresOn", expiresOn);
    form.append("file", file);
    setSaving(true);
    try {
      await uploadDocument(employeeId, form);
      showToast(t("people.saved"), "success");
      setFile(null);
      setTitle("");
      setExpiresOn("");
      onDone();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("people.loadFailed"),
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-wrap items-end gap-3">
      <Select
        label={t("people.documents.category")}
        value={category}
        onChange={(e) => setCategory(e.target.value)}
        options={HR_DOCUMENT_CATEGORIES.map((value) => ({
          value,
          label: t(`people.documents.categories.${value}`),
        }))}
      />
      <Input
        label={t("people.documents.name")}
        value={title}
        maxLength={255}
        onChange={(e) => setTitle(e.target.value)}
      />
      <Input
        label={t("people.documents.expiresOn")}
        type="date"
        value={expiresOn}
        onChange={(e) => setExpiresOn(e.target.value)}
      />
      <FileUpload
        accept={[...HR_DOCUMENT_MIME_TYPES]}
        selectedFile={file}
        dropLabel={t("people.documents.choose")}
        onFileSelect={setFile}
      />
      <Button
        variant="primary"
        disabled={saving || !file || !title.trim()}
        onClick={() => void submit()}
      >
        {t("people.documents.upload")}
      </Button>
    </div>
  );
}
