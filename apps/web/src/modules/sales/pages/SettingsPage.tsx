import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Input, useAsyncData, useToast } from "@boilerplate/ui-common";
import {
  getSalesSettings,
  saveSalesSettings,
  type SalesSettings,
} from "../api";

const PREFIXES = [
  "quotationPrefix",
  "proformaPrefix",
  "salesOrderPrefix",
  "deliveryChallanPrefix",
  "purchaseOrderPrefix",
] as const;

export function SettingsPage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { data } = useAsyncData(getSalesSettings, t("sales.failed"));
  const [edits, setEdits] = useState<Partial<SalesSettings>>({});
  if (!data) return null;
  const save = () =>
    saveSalesSettings(edits)
      .then(() => showToast(t("sales.saved"), "success"))
      .catch((e: unknown) =>
        showToast(e instanceof Error ? e.message : t("sales.failed"), "error"),
      );
  return (
    <section className="max-w-md rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
      {PREFIXES.map((key) => (
        <Input
          key={key}
          label={t(`sales.settings.${key}`)}
          maxLength={8}
          value={edits[key] ?? data[key]}
          onChange={(e) => setEdits({ ...edits, [key]: e.target.value })}
        />
      ))}
      <Input
        label={t("sales.settings.documentTerms")}
        maxLength={2000}
        value={edits.documentTerms ?? data.documentTerms ?? ""}
        onChange={(e) => setEdits({ ...edits, documentTerms: e.target.value })}
      />
      <Button
        variant="primary"
        disabled={Object.keys(edits).length === 0}
        onClick={() => void save()}
      >
        {t("sales.save")}
      </Button>
    </section>
  );
}
