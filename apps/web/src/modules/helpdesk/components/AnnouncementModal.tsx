import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  SchemaFormModal,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { branches, saveAnnouncement, type Announcement } from "../api";

type Props = {
  row: Partial<Announcement>;
  onClose: () => void;
  onDone: () => void;
};

export function AnnouncementModal({ row, onClose, onDone }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);
  const places = useAsyncData(branches, t("helpdesk.failed"));
  const initial = useMemo(() => ({ ...row }), [row]);
  const label = (key: string) => t(`helpdesk.announcement.${key}`);

  async function submit(values: Record<string, unknown>) {
    const text = (key: string) => String(values[key] ?? "").trim();
    setSaving(true);
    try {
      await saveAnnouncement(row.id, {
        title: text("title"),
        body: text("body"),
        publishOn: text("publishOn"),
        expireOn: text("expireOn") || undefined,
        branchId: text("branchId") || undefined,
      });
      showToast(label("saved"), "success");
      onDone();
      onClose();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("helpdesk.failed"), "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <SchemaFormModal
      isOpen
      title={label(row.id ? "edit" : "new")}
      cancelLabel={t("helpdesk.cancel")}
      saveLabel={label("save")}
      isSubmitting={saving}
      initial={initial}
      fields={[
        { key: "title", label: label("title"), required: true },
        { key: "body", label: label("body"), type: "textarea", required: true },
        {
          key: "publishOn",
          label: label("publishOn"),
          placeholder: "YYYY-MM-DD",
          required: true,
        },
        {
          key: "expireOn",
          label: label("expireOn"),
          placeholder: "YYYY-MM-DD",
        },
        {
          key: "branchId",
          label: label("branch"),
          type: "select",
          options: [
            { value: "", label: label("everyone") },
            ...(places.data ?? []).map((b) => ({
              value: b.id,
              label: b.name,
            })),
          ],
        },
      ]}
      onClose={onClose}
      onSubmit={(values) => void submit(values)}
    />
  );
}
