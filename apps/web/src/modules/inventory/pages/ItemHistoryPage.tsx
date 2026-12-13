import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  Button,
  PageShell,
  useAsyncData,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import {
  listItemHistory,
  listTaxCodes,
  type ItemHistoryRow,
} from "../api/masters";

export function ItemHistoryPage() {
  const { t } = useTranslation();
  const [kind, setKind] = useState<"tax" | "conversion">("tax");
  const [rows, setRows] = useState<ItemHistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const { data: taxCodes } = useAsyncData(
    listTaxCodes,
    t("inventory.loadFailed"),
  );
  const taxMap = useMemo(
    () =>
      new Map((taxCodes ?? []).map((tc) => [tc.id, `${tc.code} — ${tc.name}`])),
    [taxCodes],
  );

  useEffect(() => {
    let cancelled = false;
    listItemHistory({ type: kind, limit: 50, offset: 0 })
      .then((res) => {
        if (!cancelled) setRows(res.rows);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [kind]);

  const selectKind = (next: "tax" | "conversion") => {
    setLoading(true);
    setKind(next);
  };

  const columns: AdvancedTableColumn<ItemHistoryRow>[] = [
    { key: "effectiveFrom", title: t("inventory.history.effectiveFrom") },
    { key: "sku", title: t("inventory.items.sku") },
    { key: "itemName", title: t("inventory.name") },
    kind === "tax"
      ? {
          key: "previousTaxCodeId",
          title: t("inventory.history.previousTaxCode"),
          render: (r) =>
            r.previousTaxCodeId
              ? (taxMap.get(r.previousTaxCodeId) ?? r.previousTaxCodeId)
              : t("inventory.none"),
        }
      : {
          key: "numerator",
          title: t("inventory.history.ratio"),
          render: (r) => `${r.numerator ?? 1} : ${r.denominator ?? 1}`,
        },
    kind === "tax"
      ? {
          key: "taxCodeId",
          title: t("inventory.history.taxCode"),
          render: (r) =>
            r.taxCodeId
              ? (taxMap.get(r.taxCodeId) ?? r.taxCodeId)
              : t("inventory.none"),
        }
      : {
          key: "fromUomId",
          title: t("inventory.items.unit"),
          render: (r) => `${r.fromUomId ?? ""} -> ${r.toUomId ?? ""}`,
        },
    ...(kind === "tax"
      ? [
          {
            key: "priceIncludesTax",
            title: t("inventory.items.priceIncludesTax"),
            render: (r: ItemHistoryRow) =>
              r.priceIncludesTax ? t("common.yes") : t("common.no"),
          },
        ]
      : []),
  ];

  return (
    <PageShell
      title={t("inventory.tabs.itemHistory")}
      subtitle={t("inventory.history.subtitle")}
      actions={
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant={kind === "tax" ? "primary" : "secondary"}
            onClick={() => selectKind("tax")}
          >
            {t("inventory.history.taxChanges")}
          </Button>
          <Button
            size="sm"
            variant={kind === "conversion" ? "primary" : "secondary"}
            onClick={() => selectKind("conversion")}
          >
            {t("inventory.history.conversionChanges")}
          </Button>
        </div>
      }
    >
      <AdvancedDataTable
        data={rows}
        columns={columns}
        rowKey={(r) => r.id}
        isLoading={loading}
      />
    </PageShell>
  );
}
