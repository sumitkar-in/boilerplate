import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  Button,
  MoneyDisplay,
  StatusPill,
  useAccess,
  useAsyncData,
  useServerTable,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import { listLots, type LotRow } from "../api/lots";
import { LotEditModal } from "../components/LotEditModal";
import { LotHistoryModal } from "../components/LotHistoryModal";
import { textColumn } from "../components/masterColumns";

export function LotsPage() {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const table = useServerTable();
  const load = useCallback(
    () =>
      listLots({
        search: table.search.trim() || undefined,
        limit: table.pageSize,
        offset: (table.page - 1) * table.pageSize,
      }),
    [table.page, table.pageSize, table.search],
  );
  const { data, loading, reload } = useAsyncData(
    load,
    t("inventory.loadFailed"),
  );
  const [editing, setEditing] = useState<LotRow | null>(null);
  const [tracing, setTracing] = useState<LotRow | null>(null);

  const columns = useMemo<AdvancedTableColumn<LotRow>[]>(() => {
    const base: AdvancedTableColumn<LotRow>[] = [
      textColumn("lotNo", t("inventory.lots.lotNo"), (r) =>
        [r.lotNo, r.imei2].filter(Boolean).join(" / "),
      ),
      textColumn("sku", t("inventory.items.sku"), (r) => r.sku),
      textColumn("item", t("inventory.name"), (r) => r.item),
      textColumn("tracking", t("inventory.items.tracking"), (r) =>
        t(`inventory.items.trackings.${r.tracking}`),
      ),
      {
        key: "expiryDate",
        title: t("inventory.lots.expiryDate"),
        filterable: false,
        sortable: false,
        getValue: (r) => r.expiryDate ?? "",
        render: (r) =>
          r.expiryDate ? (
            <StatusPill label={r.expiryDate} tone="neutral" dot={false} />
          ) : (
            "—"
          ),
      },
      textColumn(
        "qty",
        t("inventory.stock.quantity"),
        (r) => `${r.quantity} ${r.unit}`,
      ),
      {
        key: "salePrice",
        title: t("inventory.items.salePrice"),
        filterable: false,
        sortable: false,
        getValue: (r) => r.salePriceMinor ?? "",
        render: (r) =>
          r.salePriceMinor ? (
            <MoneyDisplay minorUnits={r.salePriceMinor} currency="INR" />
          ) : (
            "—"
          ),
      },
    ];
    base.push({
      key: "actions",
      title: "",
      filterable: false,
      sortable: false,
      getValue: () => "",
      render: (r) => (
        <div className="flex gap-1">
          <Button size="sm" variant="ghost" onClick={() => setTracing(r)}>
            {t("inventory.lots.history")}
          </Button>
          {canConfigure && (
            <Button size="sm" variant="ghost" onClick={() => setEditing(r)}>
              {t("inventory.edit")}
            </Button>
          )}
        </div>
      ),
    });
    return base;
  }, [canConfigure, t]);

  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("inventory.tabs.lots")}
    >
      <div className="ui-page-body">
        <AdvancedDataTable<LotRow>
          data={data?.rows ?? []}
          columns={columns}
          rowKey={(r) => r.id}
          isLoading={loading}
          emptyMessage={t("inventory.lots.empty")}
          searchPlaceholder={t("inventory.search")}
          searchValue={table.search}
          onSearchChange={table.setSearch}
          pagination={{
            page: table.page,
            pageSize: table.pageSize,
            total: data?.total ?? 0,
            onPageChange: table.setPage,
            onPageSizeChange: table.setPageSize,
          }}
        />
      </div>
      {editing && (
        <LotEditModal
          lot={editing}
          currency="INR"
          onClose={() => setEditing(null)}
          onDone={() => void reload()}
        />
      )}
      {tracing && (
        <LotHistoryModal lot={tracing} onClose={() => setTracing(null)} />
      )}
    </section>
  );
}
