import { useState } from "react";
import { useTranslation } from "react-i18next";
import { BRANCH_TYPES, type BranchType } from "@boilerplate/contracts";
import { SchemaFormModal, type SchemaFieldSpec } from "@boilerplate/ui-common";
import type { Branch, BranchInput } from "../../api/branches";
import { companyField, useCompanies } from "./companyField";
import { useCompanyRegions } from "../tax/useRegions";

type Props = {
  branch: Branch | null;
  onClose: () => void;
  onSave: (input: BranchInput) => Promise<boolean>;
};

/** A branch. The code is fixed after creation: documents refer to a branch by id and show its code. */
export function BranchFormModal({ branch, onClose, onSave }: Props) {
  const { t } = useTranslation();
  const [saving, setSaving] = useState(false);
  const editing = branch !== null;
  const companies = useCompanies();
  // Present only for a country with a tax number of its own (GST in India).
  const { options, regionLabel, taxIdName } = useCompanyRegions();
  const registration: SchemaFieldSpec[] = taxIdName
    ? [
        {
          key: "jurisdictionCode",
          label: regionLabel,
          type: "select",
          options,
        },
        { key: "taxRegistrationRef", label: taxIdName, maxLength: 64 },
      ]
    : [
        {
          key: "taxRegistrationRef",
          label: t("accounting.branches.taxRef"),
          maxLength: 64,
        },
      ];
  const fields: SchemaFieldSpec[] = [
    {
      key: "branchType",
      label: t("accounting.branches.type"),
      type: "select",
      options: BRANCH_TYPES.map((v) => ({
        value: v,
        label: t(`accounting.branches.types.${v}`),
      })),
    },
    {
      key: "code",
      label: t("accounting.branches.code"),
      maxLength: 32,
      required: !editing,
      disabled: editing,
    },
    {
      key: "name",
      label: t("accounting.branches.name"),
      maxLength: 255,
      required: true,
    },
    {
      key: "address",
      label: t("accounting.branches.address"),
      type: "textarea",
      maxLength: 2000,
    },
    { key: "city", label: t("accounting.branches.city"), maxLength: 120 },
    { key: "state", label: t("accounting.branches.state"), maxLength: 120 },
    { key: "pinCode", label: t("accounting.branches.pinCode"), maxLength: 16 },
    {
      key: "phone",
      label: t("accounting.branches.phone"),
      type: "tel",
      maxLength: 32,
    },
    {
      key: "email",
      label: t("accounting.branches.email"),
      type: "email",
      maxLength: 255,
    },
    {
      key: "managerName",
      label: t("accounting.branches.manager"),
      maxLength: 255,
    },
    ...registration,
    ...companyField(t, companies, branch),
  ];

  async function submit(values: Record<string, unknown>) {
    setSaving(true);
    const text = (k: string) => String(values[k] ?? "").trim();
    const common = {
      name: text("name"),
      address: text("address") || null,
      branchType: (text("branchType") || "branch") as BranchType,
      city: text("city") || null,
      state: text("state") || null,
      pinCode: text("pinCode") || null,
      phone: text("phone") || null,
      email: text("email") || null,
      managerName: text("managerName") || null,
      taxRegistrationRef: text("taxRegistrationRef").toUpperCase() || null,
      ...(taxIdName && {
        jurisdictionCode: text("jurisdictionCode") || null,
      }),
    };
    const entityId = text("entityId") || null;
    const body = {
      ...common,
      ...(companies.length > 0 && (editing || entityId) && { entityId }),
    };
    const ok = await onSave(editing ? body : { code: text("code"), ...body });
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <SchemaFormModal
      isOpen
      title={t(
        editing ? "accounting.branches.edit" : "accounting.branches.new",
      )}
      fields={fields}
      initial={{
        code: branch?.code ?? "",
        name: branch?.name ?? "",
        address: branch?.address ?? "",
        branchType: branch?.branchType ?? "branch",
        city: branch?.city ?? "",
        state: branch?.state ?? "",
        pinCode: branch?.pinCode ?? "",
        phone: branch?.phone ?? "",
        email: branch?.email ?? "",
        managerName: branch?.managerName ?? "",
        taxRegistrationRef: branch?.taxRegistrationRef ?? "",
        jurisdictionCode: branch?.jurisdictionCode ?? "",
        entityId: branch?.entityId ?? "",
      }}
      isSubmitting={saving}
      cancelLabel={t("accounting.receivables.cancel")}
      saveLabel={t("accounting.receivables.save")}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
