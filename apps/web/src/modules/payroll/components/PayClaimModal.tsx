import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  SchemaFormModal,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { payClaim, type ClaimRow } from "../api/claims";
import { allLedgers } from "../api/payroll";

export function PayClaimModal({
  claim,
  onClose,
  onDone,
}: {
  claim: ClaimRow;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("payroll.loadFailed");
  const { data } = useAsyncData(
    useCallback(() => allLedgers(), []),
    failed,
  );
  const [saving, setSaving] = useState(false);
  if (!data) return null;

  async function submit(v: Record<string, unknown>) {
    setSaving(true);
    try {
      await payClaim(claim.id, {
        ledgerId: v.ledgerId,
        paidOn: v.paidOn || undefined,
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
      title={t("payroll.claims.payTitle", { name: claim.employeeName })}
      cancelLabel={t("payroll.cancel")}
      saveLabel={t("payroll.claims.pay")}
      isSubmitting={saving}
      initial={{}}
      fields={[
        {
          key: "ledgerId",
          label: t("payroll.claims.paidFrom"),
          type: "select",
          required: true,
          options: [
            { value: "", label: t("payroll.none") },
            ...data.map((l) => ({
              value: l.id,
              label: `${l.code} ${l.name}`,
            })),
          ],
        },
        {
          key: "paidOn",
          label: t("payroll.claims.paidOn"),
          placeholder: "YYYY-MM-DD",
        },
      ]}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
