import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SchemaFormModal, type SchemaFieldSpec } from "@boilerplate/ui-common";
import type { Company } from "../../api/companies";
import { useCompanyRegions } from "../tax/useRegions";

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

/** A further company of the tenant. */
export function CompanyFormModal({ company, onClose, onSave }: Props) {
  const { t } = useTranslation();
  const [saving, setSaving] = useState(false);
  const { options, regionLabel, taxIdName } = useCompanyRegions();
  const fields: SchemaFieldSpec[] = [
    {
      key: "code",
      label: t("accounting.companies.code"),
      maxLength: 32,
      required: !company,
      disabled: !!company,
    },
    ...FIELDS.map((key): SchemaFieldSpec => {
      const label = t(`accounting.companies.${key}`);
      return key === "jurisdictionCode" && taxIdName
        ? { key, label: regionLabel, type: "select", options }
        : { key, label, required: key === "name" };
    }),
  ];

  async function submit(values: Record<string, unknown>) {
    setSaving(true);
    const body = Object.fromEntries(
      [...(company ? [] : ["code"]), ...FIELDS].flatMap(
        (key): Array<[string, string | null]> => {
          const raw = String(values[key] ?? "").trim();
          if (raw) return [[key, UPPER.has(key) ? raw.toUpperCase() : raw]];
          // Emptied on edit: cleared, not kept.
          return company?.[key as keyof Company] ? [[key, null]] : [];
        },
      ),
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
