import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  SchemaFormModal,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { LOAN_COUNTERPARTY_TYPES } from "@boilerplate/contracts";
import { allProducts, createAccount } from "../api/loans";

const int = (v: unknown) => Number(String(v ?? "").trim());

/** A new account starts as a draft; nothing posts until it is disbursed. */
export function AccountFormModal({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("loans.loadFailed");
  const { data: products } = useAsyncData(allProducts, failed);
  const [saving, setSaving] = useState(false);

  async function submit(v: Record<string, unknown>) {
    setSaving(true);
    try {
      await createAccount({
        accountNo: String(v.accountNo).trim(),
        productId: v.productId,
        partyRef: String(v.partyRef).trim(),
        counterpartyType: v.counterpartyType || undefined,
        employeeId: String(v.employeeId ?? "").trim() || undefined,
        principalMinor: String(v.principalMinor).trim(),
        currency: String(v.currency).trim().toUpperCase(),
        rateBp: int(v.rateBp),
        termMonths: int(v.termMonths),
        startDate: String(v.startDate).trim(),
      });
      showToast(t("loans.accounts.created"), "success");
      onDone();
      onClose();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <SchemaFormModal
      isOpen
      title={t("loans.accounts.new")}
      cancelLabel={t("loans.cancel")}
      saveLabel={t("loans.save")}
      isSubmitting={saving}
      columns={2}
      initial={{ currency: "INR" }}
      fields={[
        {
          key: "accountNo",
          label: t("loans.accounts.accountNo"),
          required: true,
        },
        {
          key: "productId",
          label: t("loans.accounts.product"),
          type: "select",
          required: true,
          options: (products ?? [])
            .filter((p) => p.isActive)
            .map((p) => ({ value: p.id, label: `${p.code} ${p.name}` })),
        },
        { key: "partyRef", label: t("loans.accounts.party"), required: true },
        {
          key: "counterpartyType",
          label: t("loans.accounts.counterparty"),
          type: "select",
          options: LOAN_COUNTERPARTY_TYPES.map((c) => ({
            value: c,
            label: t(`loans.counterparty.${c}`),
          })),
        },
        {
          key: "employeeId",
          label: t("loans.accounts.employeeId"),
          placeholder: t("loans.employeeHint"),
        },
        {
          key: "principalMinor",
          label: t("loans.accounts.principal"),
          required: true,
          placeholder: t("loans.minorHint"),
        },
        {
          key: "currency",
          label: t("loans.accounts.currency"),
          required: true,
        },
        {
          key: "rateBp",
          label: t("loans.accounts.rate"),
          type: "number",
          required: true,
          placeholder: t("loans.bpHint"),
        },
        {
          key: "termMonths",
          label: t("loans.accounts.term"),
          type: "number",
          required: true,
        },
        {
          key: "startDate",
          label: t("loans.accounts.startDate"),
          required: true,
          placeholder: "YYYY-MM-DD",
        },
      ]}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
