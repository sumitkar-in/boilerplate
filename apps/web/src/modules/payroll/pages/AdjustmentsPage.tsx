import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import {
  AdvancedDataTable,
  Button,
  useAccess,
  useAsyncData,
} from "@boilerplate/ui-common";
import { listAdjustments, type PayAdjustment } from "../api/payroll";
import { AdjustmentFormModal } from "../components/AdjustmentFormModal";
import { col } from "../components/col";
import { money } from "../components/money";

export function AdjustmentsPage() {
  const { t, i18n } = useTranslation();
  const { canConfigure } = useAccess();
  const { data, reload } = useAsyncData(
    listAdjustments,
    t("payroll.loadFailed"),
  );
  const [open, setOpen] = useState(false);
  const columns = [
    col<PayAdjustment>("month", t("payroll.runs.month"), (r) => r.month),
    col<PayAdjustment>("kind", t("payroll.adjustments.kind"), (r) =>
      t(`payroll.adjustments.kinds.${r.kind}`),
    ),
    col<PayAdjustment>("amount", t("payroll.adjustments.amount"), (r) =>
      money(r.amountMinor, r.currency, i18n.language),
    ),
    col<PayAdjustment>(
      "reason",
      t("payroll.adjustments.reason"),
      (r) => r.reason,
    ),
    col<PayAdjustment>("applied", t("payroll.status"), (r) =>
      t(
        r.appliedRunId
          ? "payroll.adjustments.applied"
          : "payroll.adjustments.pending",
      ),
    ),
  ];
  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("payroll.adjustments.title")}
    >
      <div className="ui-page-body">
        <AdvancedDataTable<PayAdjustment>
          data={data ?? []}
          columns={columns}
          rowKey={(r) => r.id}
          emptyMessage={t("payroll.adjustments.empty")}
          toolbarActions={
            canConfigure ? (
              <Button variant="primary" size="sm" onClick={() => setOpen(true)}>
                <Plus size={14} aria-hidden="true" />
                {t("payroll.adjustments.new")}
              </Button>
            ) : undefined
          }
        />
      </div>
      {open && (
        <AdjustmentFormModal
          onClose={() => setOpen(false)}
          onDone={() => void reload()}
        />
      )}
    </section>
  );
}
