import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useAsyncData } from "@boilerplate/ui-common";
import {
  categories,
  items,
  listHsnCodes,
  listTaxCodes,
  uoms,
  type Item,
} from "../api/masters";
import { itemBody, itemFields, itemInitial } from "../components/itemFields";
import { MasterPage, type MasterSpec } from "../components/MasterPage";
import { textColumn } from "../components/masterColumns";

export function ItemsPage() {
  const { t } = useTranslation();
  const failed = t("inventory.loadFailed");
  const { data: units } = useAsyncData(uoms.all, failed);
  const { data: groups } = useAsyncData(categories.all, failed);
  const { data: taxCodes } = useAsyncData(listTaxCodes, failed);
  const { data: hsnCodes } = useAsyncData(listHsnCodes, failed);
  const spec = useMemo<MasterSpec<Item>>(() => {
    const unit = new Map((units ?? []).map((u) => [u.id, u.code]));
    const group = new Map((groups ?? []).map((c) => [c.id, c.name]));
    const tax = new Map((taxCodes ?? []).map((tc) => [tc.id, tc.code]));
    const hsn = new Map(
      (hsnCodes ?? []).map((h) => [h.id, `${h.kind.toUpperCase()} ${h.code}`]),
    );
    return {
      i18n: "inventory.items",
      resource: items,
      csv: "items",
      columns: [
        textColumn("sku", t("inventory.items.sku"), (r) => r.sku),
        textColumn("name", t("inventory.name"), (r) => r.name),
        textColumn("group", t("inventory.items.category"), (r) =>
          r.categoryId ? (group.get(r.categoryId) ?? "") : "",
        ),
        textColumn(
          "unit",
          t("inventory.items.unit"),
          (r) => unit.get(r.baseUomId) ?? "",
        ),
        textColumn("kind", t("inventory.items.kind"), (r) =>
          t(`inventory.items.kinds.${r.kind}`),
        ),
        textColumn("hsnSac", t("inventory.items.hsnSac"), (r) =>
          r.hsnCodeId ? (hsn.get(r.hsnCodeId) ?? "—") : "—",
        ),
        textColumn("taxCode", t("inventory.items.taxCode"), (r) =>
          r.taxCodeId ? (tax.get(r.taxCodeId) ?? "—") : "—",
        ),
        textColumn("tracking", t("inventory.items.tracking"), (r) =>
          t(`inventory.items.trackings.${r.tracking}`),
        ),
        textColumn("hasExpiry", t("inventory.items.hasExpiry"), (r) =>
          r.hasExpiry ? t("inventory.warehouses.yes") : "—",
        ),
      ],
      fields: () =>
        itemFields(
          t,
          units ?? [],
          groups ?? [],
          taxCodes ?? [],
          hsnCodes ?? [],
        ),
      initial: itemInitial,
      toBody: itemBody,
    };
  }, [units, groups, taxCodes, hsnCodes, t]);
  return <MasterPage spec={spec} />;
}
