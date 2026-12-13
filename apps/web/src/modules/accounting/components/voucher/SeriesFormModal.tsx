import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SchemaFormModal } from "@boilerplate/ui-common";
import { seriesFields } from "./seriesFields";
import type { Series, VoucherType } from "../../api";
import type { SeriesInput } from "../../api/setup";

type Props = {
  series: Series | null;
  /** Preselected voucher type for "add series" on a type. */
  voucherTypeId?: string;
  types: VoucherType[];
  onClose: () => void;
  onSave: (input: SeriesInput) => Promise<boolean>;
};

/** A numbering series. The server keeps numbers gapless and locks the format once the series has been used. */
export function SeriesFormModal({
  series,
  voucherTypeId,
  types,
  onClose,
  onSave,
}: Props) {
  const { t } = useTranslation();
  const [saving, setSaving] = useState(false);
  const editing = series !== null;

  const fields = seriesFields(t, types, editing);

  async function submit(values: Record<string, unknown>) {
    setSaving(true);
    const shared = {
      name: String(values.name ?? "").trim(),
      ...(values.prefixTemplate
        ? { prefixTemplate: String(values.prefixTemplate).trim() }
        : {}),
      ...(typeof values.padding === "number"
        ? { padding: values.padding }
        : {}),
      ...(values.resetPolicy
        ? { resetPolicy: String(values.resetPolicy) }
        : {}),
      ...(typeof values.fiscalYearStartMonth === "number"
        ? { fiscalYearStartMonth: values.fiscalYearStartMonth }
        : {}),
      isDefault: Boolean(values.isDefault),
    };
    const ok = await onSave(
      editing
        ? { ...shared, isActive: Boolean(values.isActive) }
        : {
            ...shared,
            voucherTypeId: String(values.voucherTypeId),
            code: String(values.code ?? "").trim(),
          },
    );
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <SchemaFormModal
      isOpen
      title={t(
        editing
          ? "accounting.voucherTypes.editSeries"
          : "accounting.voucherTypes.newSeries",
      )}
      fields={fields}
      initial={{
        voucherTypeId: series?.voucherTypeId ?? voucherTypeId ?? "",
        code: series?.code ?? "",
        name: series?.name ?? "",
        prefixTemplate: series?.prefixTemplate ?? "",
        padding: series ? String(series.padding) : "",
        resetPolicy: series?.resetPolicy ?? "",
        fiscalYearStartMonth: series ? String(series.fiscalYearStartMonth) : "",
        isDefault: String(series?.isDefault ?? false),
        isActive: String(series?.isActive ?? true),
      }}
      isSubmitting={saving}
      cancelLabel={t("accounting.receivables.cancel")}
      saveLabel={t("accounting.receivables.save")}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
