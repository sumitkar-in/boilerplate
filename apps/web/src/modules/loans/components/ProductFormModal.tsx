import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  SchemaFormModal,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import {
  LOAN_DAY_COUNTS,
  LOAN_METHODS,
  LOAN_PRODUCT_KINDS,
  decimalToMinor,
  minorToDecimal,
} from "@boilerplate/contracts";
import { allLedgers, saveProduct, type LoanProduct } from "../api/loans";

const id = (v: unknown) => String(v ?? "") || undefined;
const currency = (v: Record<string, unknown>) =>
  String(v.maxPrincipalCurrency ?? "")
    .trim()
    .toUpperCase() || "INR";

/** A product: its kind, how it is repaid and counted, and the four ledgers it posts to. */
export function ProductFormModal({
  row,
  onClose,
  onDone,
}: {
  row: LoanProduct | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("loans.loadFailed");
  const { data: ledgers } = useAsyncData(allLedgers, failed);
  const [saving, setSaving] = useState(false);
  const pick = (key: string) => ({
    key,
    label: t(`loans.products.${key}`),
    type: "select" as const,
    options: [
      { value: "", label: t("loans.none") },
      ...(ledgers ?? []).map((l) => ({
        value: l.id,
        label: `${l.code} ${l.name}`,
      })),
    ],
  });
  const list = (key: string, values: readonly string[], base: string) => ({
    key,
    label: t(`loans.products.${key}`),
    type: "select" as const,
    required: true,
    options: values.map((v) => ({ value: v, label: t(`${base}.${v}`) })),
  });

  async function submit(v: Record<string, unknown>) {
    setSaving(true);
    try {
      await saveProduct(row?.id ?? null, {
        code: String(v.code).trim(),
        name: String(v.name).trim(),
        kind: v.kind,
        method: v.method,
        dayCount: v.dayCount,
        principalLedgerId: id(v.principalLedgerId),
        interestLedgerId: id(v.interestLedgerId),
        accruedLedgerId: id(v.accruedLedgerId),
        settlementLedgerId: id(v.settlementLedgerId),
        requiresApproval: v.requiresApproval === true,
        maxPrincipalMinor: String(v.maxPrincipal ?? "").trim()
          ? decimalToMinor(String(v.maxPrincipal).trim(), currency(v))
          : null,
        maxPrincipalCurrency: currency(v),
        maxOpenPerEmployee: Number(v.maxOpenPerEmployee) || null,
      });
      showToast(t("loans.saved"), "success");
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
      title={t(row ? "loans.products.edit" : "loans.products.new")}
      cancelLabel={t("loans.cancel")}
      saveLabel={t("loans.save")}
      isSubmitting={saving}
      columns={2}
      initial={{
        code: row?.code,
        name: row?.name,
        kind: row?.kind ?? "loan_taken",
        method: row?.method ?? "emi",
        dayCount: row?.dayCount ?? "30_360",
        principalLedgerId: row?.principalLedgerId,
        interestLedgerId: row?.interestLedgerId,
        accruedLedgerId: row?.accruedLedgerId,
        settlementLedgerId: row?.settlementLedgerId,
        requiresApproval: String(row?.requiresApproval ?? false),
        maxPrincipalCurrency: row?.maxPrincipalCurrency ?? "INR",
        maxPrincipal: row?.maxPrincipalMinor
          ? minorToDecimal(
              row.maxPrincipalMinor,
              row.maxPrincipalCurrency ?? "INR",
            )
          : "",
        maxOpenPerEmployee: String(row?.maxOpenPerEmployee ?? ""),
      }}
      fields={[
        { key: "code", label: t("loans.code"), required: true },
        { key: "name", label: t("loans.name"), required: true },
        list("kind", LOAN_PRODUCT_KINDS, "loans.kinds"),
        list("method", LOAN_METHODS, "loans.methods"),
        list("dayCount", LOAN_DAY_COUNTS, "loans.dayCounts"),
        pick("principalLedgerId"),
        pick("interestLedgerId"),
        pick("accruedLedgerId"),
        pick("settlementLedgerId"),
        { key: "maxPrincipal", label: t("loans.products.maxPrincipal") },
        { key: "maxPrincipalCurrency", label: t("loans.products.currency") },
        {
          key: "maxOpenPerEmployee",
          label: t("loans.products.maxOpenPerEmployee"),
          type: "number",
        },
        {
          key: "requiresApproval",
          label: t("loans.products.requiresApproval"),
          type: "checkbox",
        },
      ]}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
