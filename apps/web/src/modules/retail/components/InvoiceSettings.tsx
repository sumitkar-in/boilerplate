import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  Select,
  Switch,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { PrintExtras } from "./PrintExtras";
import { getSettings, saveSettings, type RetailSettings } from "../api/retail";

/** What the full-page invoice shows. */
export function InvoiceSettings() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { data } = useAsyncData(getSettings, t("retail.failed"));
  const [edits, setEdits] = useState<Partial<RetailSettings>>({});
  if (!data) return null;
  const form = { ...data, ...edits };
  const set = (patch: Partial<RetailSettings>) =>
    setEdits({ ...edits, ...patch });
  const text = (key: "invoiceTitle" | "invoiceTerms" | "invoiceFooter") => (
    <Input
      label={t(`retail.billing.${key}`)}
      value={form[key] ?? ""}
      onChange={(e) => set({ [key]: e.target.value })}
    />
  );
  async function save() {
    try {
      await saveSettings(edits);
      showToast(t("retail.settings.saved"), "success");
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("retail.failed"), "error");
    }
  }
  return (
    <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
      <h2 className="mb-3 text-base font-semibold">
        {t("retail.billing.template")}
      </h2>
      {text("invoiceTitle")}
      {text("invoiceTerms")}
      {text("invoiceFooter")}
      <Select
        label={t("retail.billing.paper")}
        value={form.invoicePaper}
        options={[
          { value: "A4", label: "A4" },
          { value: "A5", label: "A5" },
        ]}
        onChange={(e) => set({ invoicePaper: e.target.value as "A4" | "A5" })}
      />
      <Switch
        checked={form.invoiceShowHsn}
        label={t("retail.billing.showHsn")}
        onChange={(v) => set({ invoiceShowHsn: v })}
      />
      <Switch
        checked={form.invoiceShowDiscount}
        label={t("retail.billing.showDiscount")}
        onChange={(v) => set({ invoiceShowDiscount: v })}
      />
      <PrintExtras form={form} set={set} />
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
