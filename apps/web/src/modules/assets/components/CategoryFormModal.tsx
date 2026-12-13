import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  SchemaFormModal,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { DEPRECIATION_METHODS } from "@boilerplate/contracts";
import { allLedgers, saveCategory, type AssetCategory } from "../api/assets";

const int = (v: unknown) => {
  const s = String(v ?? "").trim();
  return s ? Number(s) : undefined;
};
const id = (v: unknown) => String(v ?? "") || undefined;

/** A category and its depreciation profile: method, life or rate, and the ledgers it posts to. */
export function CategoryFormModal({
  row,
  onClose,
  onDone,
}: {
  row: AssetCategory | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("assets.loadFailed");
  const { data: ledgers } = useAsyncData(allLedgers, failed);
  const [saving, setSaving] = useState(false);
  const pick = (key: string, label: string) => ({
    key,
    label,
    type: "select" as const,
    options: [
      { value: "", label: t("assets.none") },
      ...(ledgers ?? []).map((l) => ({
        value: l.id,
        label: `${l.code} ${l.name}`,
      })),
    ],
  });

  async function submit(v: Record<string, unknown>) {
    setSaving(true);
    try {
      await saveCategory(row?.id ?? null, {
        code: String(v.code).trim(),
        name: String(v.name).trim(),
        method: v.method,
        usefulLifeMonths: int(v.usefulLifeMonths),
        salvageBp: int(v.salvageBp),
        rateBp: int(v.rateBp),
        assetLedgerId: id(v.assetLedgerId),
        accumulatedLedgerId: id(v.accumulatedLedgerId),
        expenseLedgerId: id(v.expenseLedgerId),
      });
      showToast(t("assets.saved"), "success");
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
      title={t(row ? "assets.categories.edit" : "assets.categories.new")}
      cancelLabel={t("assets.cancel")}
      saveLabel={t("assets.save")}
      isSubmitting={saving}
      columns={2}
      initial={{
        code: row?.code,
        name: row?.name,
        method: row?.method ?? "slm",
        usefulLifeMonths: row?.usefulLifeMonths?.toString(),
        salvageBp: row?.salvageBp?.toString() ?? "0",
        rateBp: row?.rateBp?.toString(),
        assetLedgerId: row?.assetLedgerId,
        accumulatedLedgerId: row?.accumulatedLedgerId,
        expenseLedgerId: row?.expenseLedgerId,
      }}
      fields={[
        { key: "code", label: t("assets.code"), required: true },
        { key: "name", label: t("assets.name"), required: true },
        {
          key: "method",
          label: t("assets.categories.method"),
          type: "select",
          required: true,
          options: DEPRECIATION_METHODS.map((m) => ({
            value: m,
            label: t(`assets.categories.methods.${m}`),
          })),
        },
        {
          key: "usefulLifeMonths",
          label: t("assets.categories.life"),
          type: "number",
        },
        { key: "rateBp", label: t("assets.categories.rate"), type: "number" },
        {
          key: "salvageBp",
          label: t("assets.categories.salvage"),
          type: "number",
        },
        pick("assetLedgerId", t("assets.categories.assetLedger")),
        pick("accumulatedLedgerId", t("assets.categories.accumulatedLedger")),
        pick("expenseLedgerId", t("assets.categories.expenseLedger")),
      ]}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
