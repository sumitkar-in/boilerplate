import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  MoneyInput,
  Select,
  Switch,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { ledgerRefs, warehouseRefs } from "../api/refs";
import { useBaseCurrency } from "../components/useBaseCurrency";
import { LoyaltySettings } from "./LoyaltySettings";
import { getSettings, saveSettings, type RetailSettings } from "../api/retail";

const ROUNDING = ["HALF_UP", "HALF_EVEN", "HALF_DOWN", "UP", "DOWN"];

/** Where bills post (sales ledger, default warehouse), how amounts round and how documents are numbered. */
export function RetailSettingsForm() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("retail.failed");
  const currency = useBaseCurrency();
  const { data } = useAsyncData(getSettings, failed);
  const { data: ledgers } = useAsyncData(ledgerRefs, failed);
  const { data: houses } = useAsyncData(warehouseRefs, failed);
  const [edits, setEdits] = useState<Partial<RetailSettings>>({});
  const form = data ? { ...data, ...edits } : null;
  const set = (patch: Partial<RetailSettings>) =>
    setEdits({ ...edits, ...patch });
  const options = (list: Array<{ id: string; name: string }> | null) => [
    { value: "", label: t("retail.choose") },
    ...(list ?? []).map((x) => ({ value: x.id, label: x.name })),
  ];
  if (!form) return null;

  async function save() {
    try {
      await saveSettings({
        ...edits,
        salesLedgerId: edits.salesLedgerId || undefined,
        defaultWarehouseId: edits.defaultWarehouseId || undefined,
        // "Choose" clears it: purchase returns then book no variance.
        ...("purchaseVarianceLedgerId" in edits
          ? { purchaseVarianceLedgerId: edits.purchaseVarianceLedgerId || null }
          : {}),
      });
      setEdits({});
      showToast(t("retail.settings.saved"), "success");
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  }
  return (
    <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
      <h2 className="mb-3 text-base font-semibold">
        {t("retail.settings.defaults")}
      </h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Select
          label={t("retail.settings.salesLedger")}
          value={form.salesLedgerId ?? ""}
          options={options(ledgers)}
          onChange={(e) => set({ salesLedgerId: e.target.value })}
        />
        <Select
          label={t("retail.settings.varianceLedger")}
          value={form.purchaseVarianceLedgerId ?? ""}
          options={options(ledgers)}
          onChange={(e) => set({ purchaseVarianceLedgerId: e.target.value })}
        />
        <Select
          label={t("retail.settings.warehouse")}
          value={form.defaultWarehouseId ?? ""}
          options={options(houses)}
          onChange={(e) => set({ defaultWarehouseId: e.target.value })}
        />
        <Select
          label={t("retail.settings.rounding")}
          value={form.roundingMode}
          options={ROUNDING.map((r) => ({ value: r, label: r }))}
          onChange={(e) => set({ roundingMode: e.target.value })}
        />
        <Input
          label={t("retail.settings.padding")}
          type="number"
          value={String(form.codePadding)}
          onChange={(e) => set({ codePadding: Number(e.target.value) })}
        />
        <Input
          label={t("retail.settings.billPrefix")}
          value={form.billPrefix}
          onChange={(e) => set({ billPrefix: e.target.value })}
        />
        <Input
          label={t("retail.settings.purchasePrefix")}
          value={form.purchasePrefix}
          onChange={(e) => set({ purchasePrefix: e.target.value })}
        />
        <Input
          label={t("retail.settings.grnPrefix")}
          value={form.grnPrefix}
          onChange={(e) => set({ grnPrefix: e.target.value })}
        />
        <Input
          label={t("retail.settings.salesReturnPrefix")}
          value={form.salesReturnPrefix}
          onChange={(e) => set({ salesReturnPrefix: e.target.value })}
        />
        <Input
          label={t("retail.settings.purchaseReturnPrefix")}
          value={form.purchaseReturnPrefix}
          onChange={(e) => set({ purchaseReturnPrefix: e.target.value })}
        />
      </div>
      <div className="mt-3">
        <Select
          label={t("retail.settings.creditLimit")}
          value={form.creditLimitAction}
          options={["warn", "block"].map((value) => ({
            value,
            label: t(`retail.settings.creditLimitActions.${value}`),
          }))}
          onChange={(e) =>
            set({ creditLimitAction: e.target.value as "warn" | "block" })
          }
        />
      </div>
      <div className="mt-3">
        <MoneyInput
          label={t("retail.settings.approvalAbove", { currency })}
          currency={currency}
          value={form.approvalAboveMinor ?? ""}
          onChange={(v) => set({ approvalAboveMinor: v || null })}
        />
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          {t("retail.settings.approvalAboveHint")}
        </p>
      </div>
      <div className="mt-3">
        <Switch
          checked={form.allowWithoutStock}
          onChange={(v) => set({ allowWithoutStock: v })}
          label={t("retail.settings.withoutStock")}
        />
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          {t("retail.settings.withoutStockHint")}
        </p>
      </div>
      <LoyaltySettings form={form} currency={currency} set={set} />
      <Button
        className="mt-3"
        variant="primary"
        disabled={Object.keys(edits).length === 0}
        onClick={() => void save()}
      >
        {t("retail.save")}
      </Button>
    </section>
  );
}
