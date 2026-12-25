import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  SchemaFormModal,
  useToast,
  type SchemaFieldSpec,
} from "@boilerplate/ui-common";
import { HELPDESK_CATEGORIES, HELPDESK_KINDS } from "@boilerplate/contracts";
import { raiseTicket } from "../api";

export function NewTicketModal({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);
  const choice = (
    key: string,
    group: string,
    values: readonly string[],
  ): SchemaFieldSpec => ({
    key,
    label: t(`helpdesk.${key}`),
    type: "select",
    required: true,
    options: [
      { value: "", label: t("helpdesk.choose") },
      ...values.map((value) => ({
        value,
        label: t(`helpdesk.${group}.${value}`),
      })),
    ],
  });

  async function submit(values: Record<string, unknown>) {
    setSaving(true);
    try {
      await raiseTicket(values);
      showToast(t("helpdesk.sent"), "success");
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
      title={t("helpdesk.new")}
      cancelLabel={t("helpdesk.cancel")}
      saveLabel={t("helpdesk.send")}
      isSubmitting={saving}
      initial={{}}
      fields={[
        choice("kind", "kinds", HELPDESK_KINDS),
        choice("category", "categories", HELPDESK_CATEGORIES),
        { key: "subject", label: t("helpdesk.subject"), required: true },
        {
          key: "body",
          label: t("helpdesk.details"),
          type: "textarea",
          required: true,
        },
      ]}
      onClose={onClose}
      onSubmit={(values) => void submit(values)}
    />
  );
}
