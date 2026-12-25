import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, SchemaFormModal, useToast } from "@boilerplate/ui-common";
import { holdPay, releasePay, type PaySlip } from "../api/payroll";

/** Holds one person's pay back, or releases it; either asks why. */
export function HoldButton({
  runId,
  slip,
  onDone,
}: {
  runId: string;
  slip: PaySlip;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  if (slip.hold?.releasedAt) return <span>{t("payroll.holds.released")}</span>;
  const held = !!slip.hold;
  const label = t(held ? "payroll.holds.release" : "payroll.holds.hold");

  async function submit(reason: string) {
    try {
      await (held ? releasePay : holdPay)(runId, slip.employeeId, reason);
      setOpen(false);
      onDone();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("payroll.loadFailed"),
        "error",
      );
    }
  }

  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        {label}
      </Button>
      {open && (
        <SchemaFormModal
          isOpen
          title={`${label}: ${slip.employeeName}`}
          cancelLabel={t("payroll.cancel")}
          saveLabel={t("payroll.save")}
          isSubmitting={false}
          initial={null}
          fields={[
            {
              key: "reason",
              label: t("payroll.adjustments.reason"),
              type: "textarea",
              required: true,
            },
          ]}
          onClose={() => setOpen(false)}
          onSubmit={(v) => void submit(String(v.reason))}
        />
      )}
    </>
  );
}
