import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  Button,
  PageShell,
  StatusPill,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import {
  getInTransit,
  getReorder,
  getTransferRegister,
  getValuation,
  type InTransitRow,
  type ReorderRow,
  type TransferRegisterRow,
  type ValuationRow,
} from "../api/reports";

type ReportTab = "valuation" | "reorder" | "in-transit" | "transfers";

export function StockReportsPage() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<ReportTab>("valuation");
  const [asOf, setAsOf] = useState(() => new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(true);
  const [valuation, setValuation] = useState<ValuationRow[]>([]);
  const [reorder, setReorder] = useState<ReorderRow[]>([]);
  const [inTransit, setInTransit] = useState<InTransitRow[]>([]);
  const [transfers, setTransfers] = useState<TransferRegisterRow[]>([]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        if (tab === "valuation") {
          const res = await getValuation({ asOf });
          if (!cancelled) setValuation(res.rows);
        } else if (tab === "reorder") {
          const res = await getReorder({});
          if (!cancelled) setReorder(res.rows);
        } else if (tab === "in-transit") {
          const res = await getInTransit();
          if (!cancelled) setInTransit(res.rows);
        } else {
          const res = await getTransferRegister({});
          if (!cancelled) setTransfers(res.rows);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [tab, asOf]);

  const selectTab = (next: ReportTab) => {
    setLoading(true);
    setTab(next);
  };

  const valCols: AdvancedTableColumn<ValuationRow>[] = [
    { key: "sku", title: t("inventory.items.sku") },
    { key: "item", title: t("inventory.name") },
    { key: "warehouse", title: t("inventory.tabs.warehouses") },
    { key: "quantity", title: t("inventory.stock.quantity") },
    { key: "valueMinor", title: t("inventory.stock.value") },
  ];

  const reorderCols: AdvancedTableColumn<ReorderRow>[] = [
    { key: "sku", title: t("inventory.items.sku") },
    { key: "item", title: t("inventory.name") },
    { key: "quantityOnHand", title: t("inventory.stock.quantity") },
    { key: "reorderLevel", title: t("inventory.items.reorderLevel") },
    {
      key: "reorderQuantity",
      title: t("inventory.items.reorderQty"),
      render: (r) => r.reorderQuantity ?? "—",
    },
  ];

  const transitCols: AdvancedTableColumn<InTransitRow>[] = [
    { key: "sku", title: t("inventory.items.sku") },
    { key: "item", title: t("inventory.name") },
    { key: "quantity", title: t("inventory.stock.quantity") },
    { key: "valueMinor", title: t("inventory.stock.value") },
  ];

  const transferCols: AdvancedTableColumn<TransferRegisterRow>[] = [
    { key: "number", title: t("inventory.stock.number") },
    { key: "dispatchDate", title: t("inventory.stock.date") },
    { key: "fromWarehouse", title: t("inventory.transfers.from") },
    { key: "toWarehouse", title: t("inventory.transfers.to") },
    {
      key: "status",
      title: t("inventory.status"),
      render: (r) => <StatusPill tone="neutral" label={r.status} />,
    },
  ];

  return (
    <PageShell
      title={t("inventory.tabs.reports")}
      subtitle={t("inventory.reports.subtitle")}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {(["valuation", "reorder", "in-transit", "transfers"] as const).map(
            (k) => (
              <Button
                key={k}
                size="sm"
                variant={tab === k ? "primary" : "secondary"}
                onClick={() => selectTab(k)}
              >
                {t(`inventory.reports.${k}`)}
              </Button>
            ),
          )}
          {tab === "valuation" && (
            <input
              type="date"
              value={asOf}
              onChange={(e) => setAsOf(e.target.value)}
              className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-200"
            />
          )}
        </div>
      }
    >
      {tab === "valuation" && (
        <AdvancedDataTable
          data={valuation}
          columns={valCols}
          rowKey={(r) => `${r.itemId}:${r.warehouseId}`}
          isLoading={loading}
        />
      )}
      {tab === "reorder" && (
        <AdvancedDataTable
          data={reorder}
          columns={reorderCols}
          rowKey={(r) => r.itemId}
          isLoading={loading}
        />
      )}
      {tab === "in-transit" && (
        <AdvancedDataTable
          data={inTransit}
          columns={transitCols}
          rowKey={(r) => r.itemId}
          isLoading={loading}
        />
      )}
      {tab === "transfers" && (
        <AdvancedDataTable
          data={transfers}
          columns={transferCols}
          rowKey={(r) => r.id}
          isLoading={loading}
        />
      )}
    </PageShell>
  );
}
