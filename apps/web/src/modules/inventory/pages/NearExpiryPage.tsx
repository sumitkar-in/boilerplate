import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Download } from "lucide-react";
import {
  AdvancedDataTable,
  Button,
  Input,
  MoneyDisplay,
  SearchableSelect,
  StatusPill,
  useAsyncData,
  useServerTable,
  useToast,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import { apiDownload } from "../../../core/api-client";
import { PdfButton } from "../../../core/components/PdfButton";
import { getNearExpiry, type NearExpiryRow } from "../api/lots";
import { warehouses } from "../api/masters";
import { textColumn } from "../components/masterColumns";

export function NearExpiryPage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const table = useServerTable();
  const [warehouseId, setWarehouseId] = useState("");
  const [daysInput, setDaysInput] = useState("");
  const { data: houses } = useAsyncData(
    warehouses.all,
    t("inventory.loadFailed"),
  );
  const days =
    daysInput.trim() && Number(daysInput) >= 0 ? Number(daysInput) : undefined;
  const load = useCallback(
    () =>
      getNearExpiry({
        warehouseId: warehouseId || undefined,
        days,
        limit: table.pageSize,
        offset: (table.page - 1) * table.pageSize,
      }),
    [days, table.page, table.pageSize, warehouseId],
  );
  const { data, loading } = useAsyncData(load, t("inventory.loadFailed"));

  const queryStr = new URLSearchParams({
    ...(warehouseId ? { warehouseId } : {}),
    ...(days !== undefined ? { days: String(days) } : {}),
  }).toString();
  const pdfPath = `/inventory/reports/near-expiry/pdf${queryStr ? `?${queryStr}` : ""}`;
  const csvPath = `/inventory/reports/near-expiry/csv${queryStr ? `?${queryStr}` : ""}`;

  async function downloadCsv() {
    try {
      const blob = await apiDownload(csvPath);
      const url = URL.createObjectURL(
        new Blob([blob], { type: "text/csv;charset=utf-8" }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = "near-expiry.csv";
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("inventory.loadFailed"),
        "error",
      );
    }
  }

  const columns = useMemo<AdvancedTableColumn<NearExpiryRow>[]>(
    () => [
      textColumn("lotNo", t("inventory.lots.lotNo"), (r) => r.lotNo),
      textColumn("sku", t("inventory.items.sku"), (r) => r.sku),
      textColumn("item", t("inventory.name"), (r) => r.item),
      textColumn(
        "warehouse",
        t("inventory.stock.warehouse"),
        (r) => r.warehouse,
      ),
      textColumn(
        "expiryDate",
        t("inventory.lots.expiryDate"),
        (r) => r.expiryDate ?? "—",
      ),
      {
        key: "daysLeft",
        title: t("inventory.lots.daysLeft"),
        filterable: false,
        sortable: false,
        getValue: (r) => String(r.daysLeft),
        render: (r) => (
          <StatusPill
            label={
              r.expired
                ? t("inventory.lots.expired")
                : `${r.daysLeft}d`
            }
            tone={r.expired ? "danger" : r.daysLeft <= 7 ? "warning" : "info"}
            dot={false}
          />
        ),
      },
      textColumn(
        "qty",
        t("inventory.stock.quantity"),
        (r) => `${r.quantity} ${r.unit}`,
      ),
      {
        key: "value",
        title: t("inventory.stock.value"),
        filterable: false,
        sortable: false,
        getValue: (r) => r.valueMinor,
        render: (r) => (
          <MoneyDisplay minorUnits={r.valueMinor} currency={r.currency} />
        ),
      },
    ],
    [t],
  );

  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("inventory.tabs.near-expiry")}
    >
      <div className="ui-page-body">
        <AdvancedDataTable<NearExpiryRow>
          data={data?.rows ?? []}
          columns={columns}
          rowKey={(r) => `${r.lotId}:${r.warehouse}`}
          isLoading={loading}
          enableGlobalSearch={false}
          emptyMessage={t("inventory.lots.nearExpiryEmpty")}
          toolbarActions={
            <div className="flex flex-wrap items-end gap-2 [&_.ui-field]:mb-0">
              <div className="w-48">
                <SearchableSelect
                  value={warehouseId}
                  options={[
                    { value: "", label: t("inventory.lots.allWarehouses") },
                    ...(houses ?? []).map((w) => ({
                      value: w.id,
                      label: w.name,
                    })),
                  ]}
                  onValueChange={setWarehouseId}
                />
              </div>
              <div className="w-28">
                <Input
                  type="number"
                  min={0}
                  max={3650}
                  placeholder={`${data?.days ?? 30}d`}
                  value={daysInput}
                  onChange={(e) => setDaysInput(e.target.value)}
                />
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void downloadCsv()}
              >
                <Download size={14} aria-hidden="true" />
                CSV
              </Button>
              <PdfButton path={pdfPath} />
            </div>
          }
          pagination={{
            page: table.page,
            pageSize: table.pageSize,
            total: data?.total ?? 0,
            onPageChange: table.setPage,
            onPageSizeChange: table.setPageSize,
          }}
        />
      </div>
    </section>
  );
}
