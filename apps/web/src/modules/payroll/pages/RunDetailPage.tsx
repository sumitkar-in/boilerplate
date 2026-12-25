import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { FileText } from "lucide-react";
import {
  AdvancedDataTable,
  Button,
  useAccess,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { getRun, payslipPdf, type PaySlip } from "../api/payroll";
import { HoldButton } from "../components/HoldButton";
import { col } from "../components/col";
import { money, saveBlob } from "../components/money";
import { PaymentBatches } from "../components/PaymentBatches";
import { RunActions } from "../components/RunActions";
import { RunSummary } from "../components/RunSummary";

/** One run: totals, every payslip with its warnings and PDF, and the approve, lock and payment-file actions. */
export function RunDetailPage() {
  const { t, i18n } = useTranslation();
  const { id = "" } = useParams();
  const { canConfigure } = useAccess();
  const { showToast } = useToast();
  const { data: run, reload } = useAsyncData(
    useCallback(() => getRun(id), [id]),
    t("payroll.loadFailed"),
  );
  if (!run) return null;
  const m = (v: string) => money(v, run.currency, i18n.language);

  async function pdf(s: PaySlip) {
    try {
      saveBlob(
        await payslipPdf(id, s.employeeId),
        `payslip-${s.employeeCode}.pdf`,
      );
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("payroll.loadFailed"),
        "error",
      );
    }
  }

  const columns = [
    col<PaySlip>("code", t("payroll.runs.code"), (r) => r.employeeCode),
    col<PaySlip>("name", t("payroll.name"), (r) => r.employeeName),
    col<PaySlip>("days", t("payroll.runs.days"), (r) => String(r.payableDays)),
    col<PaySlip>("gross", t("payroll.runs.gross"), (r) => m(r.grossMinor)),
    col<PaySlip>("ded", t("payroll.runs.deductions"), (r) =>
      m(r.deductionsMinor),
    ),
    col<PaySlip>("net", t("payroll.runs.net"), (r) => m(r.netMinor)),
    col<PaySlip>("warn", t("payroll.runs.warnings"), (r) =>
      r.warnings.map((w) => t(`payroll.warnings.${w.code}`, w.code)).join(", "),
    ),
    {
      key: "hold",
      title: "",
      filterable: false,
      sortable: false,
      getValue: () => "",
      render: (r: PaySlip) =>
        canConfigure && run.status !== "draft" ? (
          <HoldButton runId={id} slip={r} onDone={() => void reload()} />
        ) : null,
    },
    {
      key: "pdf",
      title: "",
      filterable: false,
      sortable: false,
      getValue: () => "",
      render: (r: PaySlip) => (
        <Button size="sm" variant="ghost" onClick={() => void pdf(r)}>
          <FileText size={14} aria-hidden="true" />
          {t("payroll.runs.payslip")}
        </Button>
      ),
    },
  ];
  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("payroll.runs.title")}
    >
      <div className="ui-page-body">
        <h2>
          {run.month}
          {run.kind === "supplementary"
            ? ` · ${t("payroll.runs.correction")}`
            : run.kind === "settlement"
              ? ` · ${t("payroll.runs.settlement")}: ${run.payslips[0]?.employeeName ?? ""}${run.payBy ? ` · ${t("payroll.runs.payBy", { date: run.payBy })}` : ""}`
              : ""}
        </h2>
        <p>
          {t(`payroll.statuses.${run.status}`)} · {t("payroll.runs.gross")}:{" "}
          {m(run.totalGrossMinor)} · {t("payroll.runs.net")}:{" "}
          {m(run.totalNetMinor)} · {t("payroll.runs.employer")}:{" "}
          {m(run.totalEmployerMinor)}
        </p>
        {run.loanRecoveries.length > 0 && (
          <p>
            {t("payroll.runs.loanRecoveries")}:{" "}
            {run.loanRecoveries
              .map(
                (r) =>
                  `${r.loanAccountNo} ${m(r.amountMinor)} (${t(r.appliedAt ? "payroll.runs.repaid" : "payroll.runs.notRepaid")})`,
              )
              .join(", ")}
          </p>
        )}
        <PaymentBatches run={run} />
        {canConfigure && (
          <RunActions run={run} onChanged={() => void reload()} />
        )}
        <RunSummary runId={run.id} currency={run.currency} />
        <AdvancedDataTable<PaySlip>
          data={run.payslips}
          columns={columns}
          rowKey={(r) => r.id}
          emptyMessage={t("payroll.runs.noPayslips")}
        />
      </div>
    </section>
  );
}
