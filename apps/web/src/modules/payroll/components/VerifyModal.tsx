import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  SchemaFormModal,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import {
  declarationOf,
  verifyDeclaration,
  type DeclarationRow,
} from "../api/self";
import { ITEM, rentKey } from "./declarationForm";

/** Every claim gets a decision; each starts at what was declared. */
export function VerifyModal({
  row,
  onClose,
  onDone,
}: {
  row: DeclarationRow;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("payroll.loadFailed");
  const load = useCallback(
    () => declarationOf(row.employeeId, row.taxYear),
    [row.employeeId, row.taxYear],
  );
  const { data } = useAsyncData(load, failed);
  const [saving, setSaving] = useState(false);
  if (!data) return null;
  const previous = (
    ["previousIncomeMinor", "previousTdsMinor"] as const
  ).filter((k) => data[k] !== "0");
  const claims = [
    ...data.items.map((i) => ({
      key: ITEM + i.code,
      label: data.catalogue.find((c) => c.code === i.code)?.label ?? i.code,
      declared: i.declaredMinor,
    })),
    ...data.rent.map((r, i) => ({
      key: rentKey(i, "monthlyRentMinor"),
      label: `${t("payroll.self.monthlyRent")} ${r.fromMonth} - ${r.toMonth}, ${r.city}`,
      declared: r.monthlyRentMinor,
    })),
    ...previous.map((k) => ({
      key: k,
      label: t(
        `payroll.self.${k === "previousTdsMinor" ? "previousTds" : "previousIncome"}`,
      ),
      declared: data[k],
    })),
  ];

  async function submit(v: Record<string, unknown>) {
    setSaving(true);
    const value = (key: string) => String(v[key] ?? "").trim();
    try {
      await verifyDeclaration(row.id, {
        items: data!.items.map((i) => ({
          code: i.code,
          approvedMinor: value(ITEM + i.code),
        })),
        rent: data!.rent.map((r, i) => ({
          id: r.id,
          approvedMinor: value(rentKey(i, "monthlyRentMinor")),
        })),
        ...Object.fromEntries(previous.map((k) => [k, value(k)])),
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
      title={`${t("payroll.self.verify")}: ${row.employeeName}`}
      cancelLabel={t("payroll.cancel")}
      saveLabel={t("payroll.self.verify")}
      isSubmitting={saving}
      columns={2}
      initial={Object.fromEntries(claims.map((c) => [c.key, c.declared]))}
      fields={claims.map((c) => ({
        key: c.key,
        label: `${c.label} (${t("payroll.self.declared")}: ${c.declared})`,
        required: true,
      }))}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
