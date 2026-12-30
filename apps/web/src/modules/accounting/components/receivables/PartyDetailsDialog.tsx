import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { PARTY_REGISTRATION_TYPES } from "@boilerplate/contracts";
import {
  SchemaFormModal,
  useAsyncData,
  useToast,
  type SchemaFieldSpec,
} from "@boilerplate/ui-common";
import type { Party } from "../../api/receivables";
import { msmeFields } from "./msmeFields";
import { getPartyDetails, putPartyDetails } from "../../api/partyDetails";

type Props = { party: Party; canWrite: boolean; onClose: () => void };

const text = (v: unknown) => String(v ?? "").trim() || null;

/** How a party is registered and where to reach it. The server checks the type against the tax id. */
export function PartyDetailsDialog({ party, canWrite, onClose }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);
  const { data } = useAsyncData(
    useCallback(() => getPartyDetails(party.id), [party.id]),
    t("accounting.loadFailed"),
  );
  if (!data) return null;

  const fields: SchemaFieldSpec[] = [
    {
      key: "registrationType",
      label: t("accounting.parties.registrationType"),
      type: "select",
      disabled: !canWrite,
      options: [
        { value: "", label: t("accounting.parties.notChosen") },
        ...PARTY_REGISTRATION_TYPES.map((r) => ({
          value: r,
          label: t(`accounting.parties.registrationTypes.${r}`),
        })),
      ],
    },
    {
      key: "contactPerson",
      label: t("accounting.parties.contactPerson"),
      maxLength: 150,
      disabled: !canWrite,
    },
    {
      key: "address",
      label: t("accounting.parties.address"),
      type: "textarea",
      maxLength: 2000,
      disabled: !canWrite,
    },
    {
      key: "city",
      label: t("accounting.parties.city"),
      maxLength: 100,
      disabled: !canWrite,
    },
    {
      key: "postalCode",
      label: t("accounting.parties.postalCode"),
      maxLength: 16,
      disabled: !canWrite,
    },
    ...msmeFields(t, canWrite, party.kind !== "customer"),
  ];

  async function submit(v: Record<string, unknown>) {
    setSaving(true);
    try {
      await putPartyDetails(party.id, {
        registrationType: text(v.registrationType),
        contactPerson: text(v.contactPerson),
        address: text(v.address),
        city: text(v.city),
        postalCode: text(v.postalCode),
        ...(party.kind !== "customer" && {
          msmeClass: text(v.msmeClass),
          agreedCreditDays: text(v.agreedCreditDays)
            ? Number(v.agreedCreditDays)
            : null,
        }),
      });
      showToast(t("accounting.parties.detailsSaved"), "success");
      onClose();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.parties.failed"),
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <SchemaFormModal
      isOpen
      title={t("accounting.parties.detailsTitle", { name: party.name })}
      fields={fields}
      initial={{
        registrationType: data.registrationType ?? "",
        contactPerson: data.contactPerson ?? "",
        address: data.address ?? "",
        city: data.city ?? "",
        postalCode: data.postalCode ?? "",
        msmeClass: data.msmeClass ?? "",
        agreedCreditDays: data.agreedCreditDays?.toString() ?? "",
      }}
      isSubmitting={saving}
      cancelLabel={t("accounting.receivables.cancel")}
      saveLabel={t("accounting.receivables.save")}
      onClose={onClose}
      onSubmit={canWrite ? (v) => void submit(v) : onClose}
    />
  );
}
