import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  FileUpload,
  Input,
  Select,
  useAsyncData,
} from "@boilerplate/ui-common";
import {
  HR_DOCUMENT_CATEGORIES,
  HR_DOCUMENT_MIME_TYPES,
} from "@boilerplate/contracts";
import { myFiles, uploadMyFile } from "../api/onboarding";
import { FileLines } from "./FileLines";
import { Section } from "./Section";
import { useAct } from "./useAct";

export function MyDocuments() {
  const { t } = useTranslation();
  const act = useAct();
  const { data, reload } = useAsyncData(myFiles, t("onboarding.loadFailed"));
  const [file, setFile] = useState<File | null>(null);
  const [category, setCategory] = useState<string>("identity");
  const [title, setTitle] = useState("");

  async function upload() {
    const form = new FormData();
    form.append("category", category);
    form.append("title", title.trim());
    form.append("file", file as File);
    if (!(await act(() => uploadMyFile(form)))) return;
    setFile(null);
    setTitle("");
    await reload();
  }

  return (
    <Section title={t("onboarding.mine.documents")}>
      <div className="flex flex-wrap items-end gap-3 mb-2">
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
        <FileUpload
          accept={[...HR_DOCUMENT_MIME_TYPES]}
          selectedFile={file}
          dropLabel={t("people.documents.choose")}
          onFileSelect={setFile}
        />
        <Button
          variant="primary"
          disabled={!file || !title.trim()}
          onClick={() => void upload()}
        >
          {t("people.documents.upload")}
        </Button>
      </div>
      <FileLines files={data?.rows ?? []} />
    </Section>
  );
}
