import { useTranslation } from "react-i18next";
import { Download } from "lucide-react";
import {
  AdvancedDataTable,
  Button,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { myPayslipPdf, myPayslips, type MyPayslip } from "../api/self";
import { col, drawn } from "../components/col";
import { money, saveBlob } from "../components/money";
import { StatementDownload } from "../components/StatementDownload";

export function MyPayPage() {
  const { t, i18n } = useTranslation();
  const { showToast } = useToast();
  const failed = t("payroll.loadFailed");
  const { data } = useAsyncData(myPayslips, failed);

  async function download(row: MyPayslip) {
    try {
      saveBlob(await myPayslipPdf(row.runId), `payslip-${row.month}.pdf`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  }

  const columns = [
    col<MyPayslip>("month", t("payroll.runs.month"), (r) => r.month),
    col<MyPayslip>("net", t("payroll.self.net"), (r) =>
      money(r.netMinor, r.currency, i18n.language),
    ),
    drawn<MyPayslip>("pdf", t("payroll.self.payslip"), (r) => (
      <Button size="sm" onClick={() => void download(r)}>
        <Download size={14} aria-hidden="true" />
        {t("payroll.self.download")}
      </Button>
    )),
  ];
  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("payroll.tabs.my-pay")}
    >
      <div className="ui-page-body">
        <AdvancedDataTable<MyPayslip>
          data={data ?? []}
          columns={columns}
          rowKey={(r) => r.runId}
          emptyMessage={t("payroll.self.noPayslips")}
          toolbarActions={<StatementDownload />}
        />
      </div>
    </section>
  );
}
