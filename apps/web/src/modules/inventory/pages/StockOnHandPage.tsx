import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  MoneyDisplay,
  Select,
  useAsyncData,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import { PdfButton } from "../../../core/components/PdfButton";
import { listBranchRefs, listStockOnHand, type StockLevel } from "../api/stock";
import { StockReconciliation } from "../components/StockReconciliation";
import { InventoryCsv } from "../components/InventoryCsv";
import { StockListPage } from "../components/StockListPage";
import { textColumn } from "../components/masterColumns";

export function StockOnHandPage() {
  const { t } = useTranslation();
  const [branchId, setBranchId] = useState("");
  // Counts imports, so that the list is read again after one.
  const [imports, setImports] = useState(0);
  const { data: branches } = useAsyncData(
    useCallback(() => listBranchRefs(), []),
    t("inventory.loadFailed"),
  );
  const load = useCallback(
    (q: ServerTableQuery) => listStockOnHand(q, branchId),
    [branchId],
  );
  const columns = useMemo(
    () => [
      textColumn<StockLevel>("sku", t("inventory.items.sku"), (r) => r.sku),
      textColumn<StockLevel>("item", t("inventory.name"), (r) => r.item),
      textColumn<StockLevel>(
        "warehouse",
        t("inventory.stock.warehouse"),
        (r) => r.warehouse,
      ),
      textColumn<StockLevel>(
        "branch",
        t("inventory.stock.branch"),
        (r) => branches?.find((b) => b.id === r.branchId)?.name ?? "",
      ),
      textColumn<StockLevel>(
        "qty",
        t("inventory.stock.quantity"),
        (r) => `${r.quantity} ${r.unit}`,
      ),
      {
        key: "value",
        title: t("inventory.stock.value"),
        filterable: false,
        sortable: false,
        getValue: (r: StockLevel) => r.valueMinor,
        render: (r: StockLevel) => (
          <MoneyDisplay minorUnits={r.valueMinor} currency={r.currency} />
        ),
      },
    ],
    [t, branches],
  );
  return (
    <StockListPage<StockLevel>
      // A new filter starts again from the first page.
      key={`${branchId}:${imports}`}
      i18n="inventory.stock"
      load={load}
      columns={columns}
      rowKey={(r) => `${r.itemId}:${r.warehouseId}`}
      searchable={false}
      toolbar={() => (
        <>
          {(branches?.length ?? 0) > 0 && (
            <Select
              aria-label={t("inventory.stock.branch")}
              value={branchId}
              options={[
                { value: "", label: t("inventory.stock.allBranches") },
                ...(branches ?? []).map((b) => ({
                  value: b.id,
                  label: b.name,
                })),
              ]}
              onChange={(e) => setBranchId(e.target.value)}
            />
          )}
          <InventoryCsv
            exports="stock-on-hand"
            imports="opening-stock"
            onImported={() => setImports((n) => n + 1)}
          />
          <PdfButton
            path={`/inventory/reports/stock-on-hand/pdf${branchId ? `?branchId=${branchId}` : ""}`}
          />
        </>
      )}
      footer={<StockReconciliation />}
    />
  );
}
