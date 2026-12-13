import { useTranslation } from "react-i18next";
import { NoteComposerModal } from "@boilerplate/ui-common";
import type { NoteInput } from "../api";

export function NoteComposer({
  open,
  value,
  isSubmitting,
  onChange,
  onCancel,
  onSave,
}: {
  open: boolean;
  value: NoteInput;
  isSubmitting: boolean;
  onChange: (value: NoteInput) => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  const { t } = useTranslation();

  return (
    <NoteComposerModal
      open={open}
      value={value}
      isSubmitting={isSubmitting}
      modalTitle={t("notes.createNote")}
      titleLabel={t("notes.titleLabel")}
      titlePlaceholder={t("notes.titlePlaceholder")}
      contentLabel={t("notes.contentLabel")}
      contentPlaceholder={t("notes.contentPlaceholder")}
      cancelLabel={t("notes.cancel")}
      saveLabel={t("notes.save")}
      savingLabel={t("notes.saving")}
      onChange={onChange}
      onCancel={onCancel}
      onSave={onSave}
    />
  );
}
