import { useState } from "react";
import { useTranslation } from "react-i18next";
import { HR_DOCUMENT_MIME_TYPES } from "@boilerplate/contracts";
import { Button, parseMajorToMinor, useToast } from "@boilerplate/ui-common";
import { addClaim } from "../api/claims";

const EMPTY = {
  kind: "",
  categoryId: "",
  amountMinor: "",
  reason: "",
  instalments: "",
};

export function ClaimForm({
  categories,
  maxInstalments,
  onDone,
}: {
  categories: Array<{ id: string; name: string }>;
  maxInstalments: number;
  onDone: () => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [form, setForm] = useState(EMPTY);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof EMPTY) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));
  const advance = form.kind === "advance";
  const ready =
    form.kind &&
    form.amountMinor &&
    form.reason.length >= 3 &&
    (advance || (form.categoryId && file));

  async function send() {
    setBusy(true);
    try {
      // Typed as money (1000.50); sent in minor units.
      const typed = {
        ...form,
        amountMinor: parseMajorToMinor(form.amountMinor),
      };
      await addClaim(
        advance ? { ...typed, categoryId: "" } : { ...typed, instalments: "" },
        advance ? null : file,
      );
      setForm(EMPTY);
      setFile(null);
      showToast(t("payroll.saved"), "success");
      await onDone();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("payroll.loadFailed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      <select
        aria-label={t("payroll.claims.kind")}
        value={form.kind}
        onChange={set("kind")}
      >
        <option value="">{t("payroll.claims.kind")}</option>
        <option value="reimbursement">
          {t("payroll.claims.kinds.reimbursement")}
        </option>
        <option value="advance">{t("payroll.claims.kinds.advance")}</option>
      </select>
      {form.kind === "reimbursement" && (
        <select
          aria-label={t("payroll.claims.category")}
          value={form.categoryId}
          onChange={set("categoryId")}
        >
          <option value="">{t("payroll.claims.category")}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      )}
      <input
        aria-label={t("payroll.claims.amount")}
        placeholder={t("payroll.claims.amount")}
        inputMode="decimal"
        value={form.amountMinor}
        onChange={set("amountMinor")}
      />
      {advance && (
        <input
          type="number"
          min={1}
          max={maxInstalments}
          aria-label={t("payroll.claims.instalments")}
          placeholder={t("payroll.claims.instalments")}
          value={form.instalments}
          onChange={set("instalments")}
        />
      )}
      <input
        aria-label={t("payroll.claims.reason")}
        placeholder={t("payroll.claims.reason")}
        value={form.reason}
        onChange={set("reason")}
      />
      {form.kind === "reimbursement" && (
        <input
          type="file"
          aria-label={t("payroll.claims.receipt")}
          accept={HR_DOCUMENT_MIME_TYPES.join(",")}
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      )}
      <Button size="sm" disabled={!ready || busy} onClick={() => void send()}>
        {t("payroll.claims.send")}
      </Button>
    </div>
  );
}
