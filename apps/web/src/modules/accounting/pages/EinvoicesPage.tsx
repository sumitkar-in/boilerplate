import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Download, Send, Truck } from "lucide-react";
import {
  AdvancedDataTable,
  Button,
  ErrorState,
  useAccess,
  useAsyncData,
  useServerTable,
} from "@boilerplate/ui-common";
import { listEinvoices, type EinvoiceRow } from "../api/einvoices";
import { einvoiceColumns } from "../components/tax/einvoiceColumns";
import { EwayBillModal } from "../components/tax/EwayBillModal";
import { useEinvoiceActions } from "../components/tax/useEinvoiceActions";

/** E-invoices and e-way bills for our sales: download the file, or send it when a provider is set up. */
export function EinvoicesPage() {
  const { t } = useTranslation();
  const { canWrite } = useAccess();
  const table = useServerTable();
  const { page, pageSize, setPage } = table;
  const load = useCallback(
    () => listEinvoices(pageSize, (page - 1) * pageSize),
    [page, pageSize],
  );
  const { data, error, reload } = useAsyncData(
    load,
    t("accounting.loadFailed"),
  );
  const { download, send } = useEinvoiceActions(reload);
  const [moving, setMoving] = useState<EinvoiceRow | null>(null);
  const canSend = canWrite && data?.providerEnabled;

  const actions = (r: EinvoiceRow) => (
    <div className="flex gap-2">
      <Button size="sm" variant="secondary" onClick={() => void download(r)}>
        <Download size={14} aria-hidden /> JSON
      </Button>
      {canSend && r.einvoiceStatus !== "generated" && (
        <Button size="sm" onClick={() => void send(r, { type: "einvoice" })}>
          <Send size={14} aria-hidden /> {t("accounting.einvoice.send")}
        </Button>
      )}
      {canSend && r.ewaybillStatus !== "generated" && (
        <Button size="sm" variant="secondary" onClick={() => setMoving(r)}>
          <Truck size={14} aria-hidden /> {t("accounting.einvoice.ewaybill")}
        </Button>
      )}
    </div>
  );

  return (
    <section
      className="flex flex-col gap-3"
      aria-label={t("accounting.tabs.einvoices")}
    >
      {data && !data.providerEnabled && (
        <p className="text-xs text-[var(--text-muted)] m-0">
          {t("accounting.einvoice.manual")}
        </p>
      )}
      {error && <ErrorState title={error} onRetry={() => void reload()} />}
      <AdvancedDataTable<EinvoiceRow>
        data={data?.rows ?? []}
        columns={einvoiceColumns(t, actions)}
        rowKey={(r) => r.voucherId}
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
      {moving && (
        <EwayBillModal
          onClose={() => setMoving(null)}
          onSend={(distanceKm, vehicleNo) => {
            void send(moving, { type: "ewaybill", distanceKm, vehicleNo });
            setMoving(null);
          }}
        />
      )}
    </section>
  );
}
