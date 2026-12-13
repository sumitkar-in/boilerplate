import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  SchemaFormModal,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { allCategories, createAsset } from "../api/assets";

/** A new draft asset. Amounts are in minor units, like the other business modules. */
export function AssetFormModal({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("assets.loadFailed");
  const { data: cats } = useAsyncData(allCategories, failed);
  const [saving, setSaving] = useState(false);

  async function submit(v: Record<string, unknown>) {
    setSaving(true);
    try {
      const salvage = String(v.salvageMinor ?? "").trim();
      await createAsset({
        assetNo: String(v.assetNo).trim(),
        name: String(v.name).trim(),
        categoryId: v.categoryId,
        purchaseDate: v.purchaseDate,
        costMinor: String(v.costMinor).trim(),
        ...(salvage ? { salvageMinor: salvage } : {}),
      });
      showToast(t("assets.register.created"), "success");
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
      title={t("assets.register.new")}
      cancelLabel={t("assets.cancel")}
      saveLabel={t("assets.save")}
      isSubmitting={saving}
      columns={2}
      initial={{ purchaseDate: "" }}
      fields={[
        { key: "assetNo", label: t("assets.register.assetNo"), required: true },
        { key: "name", label: t("assets.name"), required: true },
        {
          key: "categoryId",
          label: t("assets.tabs.categories"),
          type: "select",
          required: true,
          options: (cats ?? [])
            .filter((c) => c.isActive)
            .map((c) => ({ value: c.id, label: `${c.code} ${c.name}` })),
        },
        {
          key: "purchaseDate",
          label: t("assets.register.purchaseDate"),
          required: true,
          placeholder: "YYYY-MM-DD",
        },
        {
          key: "costMinor",
          label: t("assets.register.cost"),
          required: true,
          placeholder: t("assets.minorHint"),
        },
        {
          key: "salvageMinor",
          label: t("assets.register.salvage"),
          placeholder: t("assets.minorHint"),
        },
      ]}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
