import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SchemaFormModal, useToast } from "@boilerplate/ui-common";
import { saveMyDeclaration, type Declaration } from "../api/self";
import { declarationFields } from "./declarationFields";
import { initialValues, requestBody } from "./declarationForm";

/** The employee's claims for the year. Saving submits them for verification. */
export function DeclarationModal({
  declaration,
  onClose,
  onDone,
}: {
  declaration: Declaration;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);

  async function submit(v: Record<string, unknown>) {
    setSaving(true);
    try {
      await saveMyDeclaration(requestBody(declaration, v, true));
      showToast(t("payroll.saved"), "success");
      onDone();
      onClose();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("payroll.loadFailed"),
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <SchemaFormModal
      isOpen
      title={t("payroll.self.declare")}
      cancelLabel={t("payroll.cancel")}
      saveLabel={t("payroll.self.submit")}
      isSubmitting={saving}
      columns={2}
      initial={initialValues(declaration) as Record<string, string>}
      fields={declarationFields(t, declaration)}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
