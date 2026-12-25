import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Download } from "lucide-react";
import {
  AdvancedDataTable,
  Button,
  ErrorState,
  Input,
  Select,
  useAsyncData,
  useServerTable,
  useToast,
} from "@boilerplate/ui-common";
import {
  exportGstReport,
  GST_REPORTS,
  getGstReport,
  type GstPeriod,
  type GstReport,
} from "../api/gstReturns";
import { gstColumns } from "../components/tax/gstColumns";
import { lastMonth, saveFile } from "../components/tax/gstPeriod";

/** GST registers and return figures for a month, as posted. Filing stays on the GST portal. */
export function GstReturnsPage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const table = useServerTable();
  const { page, pageSize, setPage } = table;
  const [report, setReport] = useState<GstReport>("gstr1");
  const [period, setPeriod] = useState<GstPeriod>(lastMonth);
  const load = useCallback(
    () => getGstReport(report, period, pageSize, (page - 1) * pageSize),
    [report, period, page, pageSize],
  );
  const { data, error } = useAsyncData(load, t("accounting.loadFailed"));

  async function exportCsv() {
    try {
      saveFile(await exportGstReport(report, period), `${report}.csv`);
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.loadFailed"),
        "error",
      );
    }
  }
  const change = (next: () => void) => {
    next();
    setPage(1);
  };

  return (
    <section
      className="flex flex-col gap-3"
      aria-label={t("accounting.tabs.gst-returns")}
    >
      <div className="flex flex-wrap items-end gap-3">
        <Select
          label={t("accounting.gst.report")}
          value={report}
          options={GST_REPORTS.map((r) => ({
            value: r,
            label: t(`accounting.gst.reports.${r}`),
          }))}
          onChange={(e) => change(() => setReport(e.target.value as GstReport))}
        />
        <Input
          type="date"
          label={t("accounting.gst.from")}
          value={period.from}
          onChange={(e) =>
            change(() => setPeriod({ ...period, from: e.target.value }))
          }
        />
        <Input
          type="date"
          label={t("accounting.gst.to")}
          value={period.to}
          onChange={(e) =>
            change(() => setPeriod({ ...period, to: e.target.value }))
          }
        />
        {(data?.gstins.filter(Boolean).length ?? 0) > 1 && (
          <Select
            label={t("accounting.gst.columns.gstin")}
            value={period.gstin ?? data?.gstin ?? ""}
            options={data!.gstins
              .filter(Boolean)
              .map((g) => ({ value: g, label: g }))}
            onChange={(e) =>
              change(() => setPeriod({ ...period, gstin: e.target.value }))
            }
          />
        )}
        <Button variant="secondary" onClick={() => void exportCsv()}>
          <Download size={16} aria-hidden /> {t("accounting.gst.export")}
        </Button>
      </div>
      <p className="text-xs text-[var(--text-muted)] m-0">
        {t("accounting.gst.note", { gstin: data?.gstin || "-" })}
        {data && data.excluded > 0
          ? ` ${t("accounting.gst.excluded", { count: data.excluded })}`
          : ""}
      </p>
      {error && <ErrorState title={error} />}
      <AdvancedDataTable<Record<string, string | number | null>>
        data={data?.rows ?? []}
        columns={gstColumns(data?.columns ?? [], t)}
        rowKey={(r) => JSON.stringify(r)}
        isLoading={data === null && !error}
        emptyMessage={t("accounting.reports.empty")}
        enableToolbar={false}
        pagination={{
          page,
          pageSize,
          total: data?.total ?? 0,
          onPageChange: setPage,
          onPageSizeChange: table.setPageSize,
        }}
      />
    </section>
  );
}
