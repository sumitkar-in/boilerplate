import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  SchemaFormModal,
  useAccess,
  useToast,
} from "@boilerplate/ui-common";
import { reverseWeekly, wageSlip, type WeeklyPayRow } from "../api/claims";
import { saveBlob } from "./money";

/** A paid week: its wage slip, and taking it back if it was wrong. */
export function WeeklyRowActions({
  row,
  onDone,
}: {
  row: WeeklyPayRow;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const { showToast } = useToast();
  const [asking, setAsking] = useState(false);
  if (row.status !== "paid") return null;
  const failed = (e: unknown) =>
    showToast(
      e instanceof Error ? e.message : t("payroll.loadFailed"),
      "error",
    );

  return (
    <span className="flex gap-2">
      <Button
        size="sm"
        variant="ghost"
        onClick={() =>
          void wageSlip(row.id)
            .then((b) => saveBlob(b, `wage-slip-${row.fromDate}.pdf`))
            .catch(failed)
        }
      >
        {t("payroll.weekly.slip")}
      </Button>
      {canConfigure && (
        <Button size="sm" variant="ghost" onClick={() => setAsking(true)}>
          {t("payroll.weekly.reverse")}
        </Button>
      )}
      {asking && (
        <SchemaFormModal
          isOpen
          title={`${t("payroll.weekly.reverse")}: ${row.employeeName}`}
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
          onClose={() => setAsking(false)}
          onSubmit={(v) =>
            void reverseWeekly(row.id, String(v.reason))
              .then(() => {
                setAsking(false);
                onDone();
              })
              .catch(failed)
          }
        />
      )}
    </span>
  );
}
