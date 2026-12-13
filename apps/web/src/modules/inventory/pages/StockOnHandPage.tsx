import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { MoneyDisplay } from "@boilerplate/ui-common";
import { PdfButton } from "../../../core/components/PdfButton";
import { listStockOnHand, type StockLevel } from "../api/stock";
import { StockReconciliation } from "../components/StockReconciliation";
import { StockListPage } from "../components/StockListPage";
import { textColumn } from "../components/masterColumns";

export function StockOnHandPage() {
  const { t } = useTranslation();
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
    [t],
  );
  return (
    <StockListPage<StockLevel>
      i18n="inventory.stock"
      load={listStockOnHand}
      columns={columns}
      rowKey={(r) => `${r.itemId}:${r.warehouseId}`}
      searchable={false}
      toolbar={() => <PdfButton path="/inventory/reports/stock-on-hand/pdf" />}
      footer={<StockReconciliation />}
    />
  );
}
