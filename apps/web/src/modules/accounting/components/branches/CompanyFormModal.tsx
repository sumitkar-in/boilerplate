import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SchemaFormModal, type SchemaFieldSpec } from "@boilerplate/ui-common";
import type { Company } from "../../api/companies";

type Props = {
  company: Company | null;
  onClose: () => void;
  onSave: (body: Record<string, unknown>) => Promise<boolean>;
};

const FIELDS = [
  "name",
  "gstin",
  "panNumber",
  "jurisdictionCode",
  "address",
  "city",
  "pinCode",
  "phone",
  "email",
] as const;
const UPPER = new Set(["gstin", "panNumber"]);

/** A further company of the tenant. Empty fields are left out, so the server keeps what it has. */
export function CompanyFormModal({ company, onClose, onSave }: Props) {
  const { t } = useTranslation();
  const [saving, setSaving] = useState(false);
  const fields: SchemaFieldSpec[] = [
    {
      key: "code",
      label: t("accounting.companies.code"),
      maxLength: 32,
      required: !company,
      disabled: !!company,
    },
    ...FIELDS.map((key) => ({
      key,
      label: t(`accounting.companies.${key}`),
      required: key === "name",
    })),
  ];

  async function submit(values: Record<string, unknown>) {
    setSaving(true);
    const body = Object.fromEntries(
      [...(company ? [] : ["code" as const]), ...FIELDS].flatMap((key) => {
        const raw = String(values[key] ?? "").trim();
        return raw ? [[key, UPPER.has(key) ? raw.toUpperCase() : raw]] : [];
      }),
    );
    const ok = await onSave(body);
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <SchemaFormModal
      isOpen
      title={t(
        company ? "accounting.companies.edit" : "accounting.companies.new",
      )}
      fields={fields}
      initial={Object.fromEntries(
        (["code", ...FIELDS] as const).map((k) => [k, company?.[k] ?? ""]),
      )}
      isSubmitting={saving}
      cancelLabel={t("accounting.receivables.cancel")}
      saveLabel={t("accounting.receivables.save")}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
