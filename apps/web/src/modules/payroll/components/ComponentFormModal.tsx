import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  SchemaFormModal,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { componentFields } from "./componentFields";
import { allLedgers, saveComponent, type PayComponent } from "../api/payroll";

const id = (v: unknown) => String(v ?? "") || undefined;

/** A pay component: what it is, how it is worked out (fixed, formula or statutory), and the ledgers it posts to. */
export function ComponentFormModal({
  row,
  onClose,
  onDone,
}: {
  row: PayComponent | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("payroll.loadFailed");
  const { data: ledgers } = useAsyncData(allLedgers, failed);
  const [saving, setSaving] = useState(false);
  const ledgerOptions = [
    { value: "", label: t("payroll.none") },
    ...(ledgers ?? []).map((l) => ({
      value: l.id,
      label: `${l.code} ${l.name}`,
    })),
  ];

  async function submit(v: Record<string, unknown>) {
    setSaving(true);
    try {
      await saveComponent(row?.id ?? null, {
        code: String(v.code).trim(),
        name: String(v.name).trim(),
        kind: v.kind,
        calc: v.calc,
        formula: id(v.formula),
        statutory: id(v.statutory),
        taxable: v.taxable === true,
        countsInGross: v.countsInGross === true,
        prorate: v.prorate === true,
        expenseLedgerId: id(v.expenseLedgerId),
        payableLedgerId: id(v.payableLedgerId),
      });
      showToast(t("payroll.saved"), "success");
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
      title={t(row ? "payroll.components.edit" : "payroll.components.new")}
      cancelLabel={t("payroll.cancel")}
      saveLabel={t("payroll.save")}
      isSubmitting={saving}
      columns={2}
      initial={{
        code: row?.code,
        name: row?.name,
        kind: row?.kind ?? "earning",
        calc: row?.calc ?? "fixed",
        formula: row?.formula,
        statutory: row?.statutory,
        taxable: String(row?.taxable ?? false),
        countsInGross: String(row?.countsInGross ?? false),
        prorate: String(row?.prorate ?? true),
        expenseLedgerId: row?.expenseLedgerId,
        payableLedgerId: row?.payableLedgerId,
      }}
      fields={componentFields(t, ledgerOptions, !!row)}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
