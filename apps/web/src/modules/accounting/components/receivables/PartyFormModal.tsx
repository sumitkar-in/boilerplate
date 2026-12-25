import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SchemaFormModal, type SchemaFieldSpec } from "@boilerplate/ui-common";
import type { Party, PartyInput, PartyKind } from "../../api/receivables";
import type { SupplyType } from "../../api/tax";
import { useCompanyRegions } from "../tax/useRegions";

type Props = {
  party: Party | null;
  /** The party's tax jurisdiction, shown only to roles that may change it. */
  jurisdiction: string;
  supplyType: string;
  canSetJurisdiction: boolean;
  onClose: () => void;
  onSave: (
    input: PartyInput,
    jurisdiction: string,
    supplyType: SupplyType,
  ) => Promise<boolean>;
};

const KINDS: PartyKind[] = ["customer", "vendor", "both"];
const SUPPLY_TYPES: SupplyType[] = ["regular", "sez", "overseas"];

/** Create or edit a party. The code and kind are fixed once created (its ledgers are built from them). */
export function PartyFormModal({
  party,
  jurisdiction,
  supplyType,
  canSetJurisdiction,
  onClose,
  onSave,
}: Props) {
  const { t } = useTranslation();
  const [saving, setSaving] = useState(false);
  const editing = party !== null;
  const regions = useCompanyRegions();

  const fields: SchemaFieldSpec[] = [
    {
      key: "code",
      label: t("accounting.parties.code"),
      maxLength: 32,
      required: !editing,
      disabled: editing,
    },
    {
      key: "kind",
      label: t("accounting.parties.kind"),
      type: "select",
      disabled: editing,
      options: KINDS.map((k) => ({
        value: k,
        label: t(`accounting.parties.kinds.${k}`),
      })),
    },
    {
      key: "name",
      label: t("accounting.parties.name"),
      maxLength: 255,
      required: true,
    },
    {
      key: "email",
      label: t("accounting.parties.email"),
      type: "email",
      maxLength: 320,
    },
    { key: "phone", label: t("accounting.parties.phone"), maxLength: 32 },
    { key: "taxId", label: t("accounting.parties.taxId"), maxLength: 64 },
    ...(canSetJurisdiction
      ? [
          regions.options.length > 0
            ? {
                key: "jurisdiction",
                label: t("accounting.parties.jurisdiction"),
                type: "select" as const,
                options: [
                  { value: "", label: t("accounting.tax.notChosen") },
                  ...regions.options,
                ],
              }
            : {
                key: "jurisdiction",
                label: t("accounting.parties.jurisdiction"),
                maxLength: 32,
              },
        ]
      : []),
    ...(canSetJurisdiction
      ? [
          {
            key: "supplyType",
            label: t("accounting.parties.supplyType"),
            type: "select" as const,
            options: SUPPLY_TYPES.map((s) => ({
              value: s,
              label: t(`accounting.parties.supplyTypes.${s}`),
            })),
          },
        ]
      : []),
    ...(editing
      ? [
          {
            key: "isActive",
            label: t("accounting.parties.active"),
            type: "checkbox" as const,
          },
        ]
      : []),
  ];

  async function submit(values: Record<string, unknown>) {
    setSaving(true);
    const contact = {
      name: String(values.name ?? "").trim(),
      ...(values.email ? { email: String(values.email).trim() } : {}),
      ...(values.phone ? { phone: String(values.phone).trim() } : {}),
      ...(values.taxId ? { taxId: String(values.taxId).trim() } : {}),
    };
    const ok = await onSave(
      editing
        ? { ...contact, isActive: Boolean(values.isActive) }
        : {
            code: String(values.code ?? "").trim(),
            kind: (values.kind as PartyKind) ?? "customer",
            ...contact,
          },
      String(values.jurisdiction ?? "").trim(),
      (values.supplyType as SupplyType) ?? "regular",
    );
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <SchemaFormModal
      isOpen
      title={t(
        editing ? "accounting.parties.edit" : "accounting.parties.create",
      )}
      fields={fields}
      initial={
        party
          ? {
              code: party.code,
              kind: party.kind,
              name: party.name,
              email: party.email ?? "",
              phone: party.phone ?? "",
              taxId: party.taxId ?? "",
              jurisdiction,
              supplyType,
              isActive: String(party.isActive),
            }
          : { kind: "customer", jurisdiction, supplyType }
      }
      isSubmitting={saving}
      cancelLabel={t("accounting.receivables.cancel")}
      saveLabel={t("accounting.receivables.save")}
      onClose={onClose}
      onSubmit={(values) => void submit(values)}
    />
  );
}
