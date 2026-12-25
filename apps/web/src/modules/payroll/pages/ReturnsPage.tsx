import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Download, Plus, Trash2 } from "lucide-react";
import {
  AdvancedDataTable,
  Button,
  useAccess,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { tdsReturnFile } from "../api/payroll";
import { listChallans, removeChallan, type Challan } from "../api/returns";
import { ChallanModal } from "../components/ChallanModal";
import { CompanyPicker } from "../components/CompanyPicker";
import { col, drawn } from "../components/col";
import { money, saveBlob } from "../components/money";
import { QuarterExport } from "../components/QuarterExport";

export function ReturnsPage() {
  const { t, i18n } = useTranslation();
  const { canConfigure } = useAccess();
  const { showToast } = useToast();
  const failed = t("payroll.loadFailed");
  const [company, setCompany] = useState("main");
  const load = useCallback(() => listChallans(company), [company]);
  const { data, reload } = useAsyncData(load, failed);
  const [open, setOpen] = useState(false);
  const run = (work: () => Promise<unknown>) =>
    work().catch((e: unknown) =>
      showToast(e instanceof Error ? e.message : failed, "error"),
    );

  const columns = [
    col<Challan>(
      "date",
      t("payroll.returns.depositedOn"),
      (r) => r.depositedOn,
    ),
    col<Challan>(
      "challan",
      t("payroll.returns.serial"),
      (r) => `${r.bsrCode} / ${r.serial}`,
    ),
    col<Challan>("amount", t("payroll.adjustments.amount"), (r) =>
      money(r.amountMinor, r.currency, i18n.language),
    ),
    col<Challan>("months", t("payroll.runs.month"), (r) =>
      r.allocations.map((a) => a.month).join(", "),
    ),
    drawn<Challan>("remove", t("payroll.self.remove"), (r) =>
      canConfigure ? (
        <Button
          size="sm"
          aria-label={t("payroll.self.remove")}
          onClick={() => void run(() => removeChallan(r.id).then(reload))}
        >
          <Trash2 size={14} aria-hidden="true" />
        </Button>
      ) : null,
    ),
  ];
  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("payroll.tabs.returns")}
    >
      <div className="ui-page-body">
        <CompanyPicker value={company} onChange={setCompany} />
        {canConfigure && (
          <QuarterExport
            icon={<Download size={14} aria-hidden="true" />}
            onExport={(year, quarter) =>
              run(async () =>
                saveBlob(
                  await tdsReturnFile(year, quarter, company),
                  `salary-tax-${year}-q${quarter}.csv`,
                ),
              )
            }
          />
        )}
        <AdvancedDataTable<Challan>
          data={data ?? []}
          columns={columns}
          rowKey={(r) => r.id}
          emptyMessage={t("payroll.returns.noChallans")}
          toolbarActions={
            canConfigure ? (
              <Button variant="primary" size="sm" onClick={() => setOpen(true)}>
                <Plus size={14} aria-hidden="true" />
                {t("payroll.returns.addChallan")}
              </Button>
            ) : undefined
          }
        />
      </div>
      {open && (
        <ChallanModal
          company={company}
          onClose={() => setOpen(false)}
          onDone={() => void reload()}
        />
      )}
    </section>
  );
}
