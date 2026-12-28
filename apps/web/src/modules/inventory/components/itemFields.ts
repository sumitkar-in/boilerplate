import type { TFunction } from "i18next";
import { ITEM_KINDS, ITEM_TRACKING } from "@boilerplate/contracts";
import type { SchemaFieldSpec } from "@boilerplate/ui-common";
import type {
  Category,
  HsnCodeOption,
  Item,
  TaxCodeOption,
  Uom,
} from "../api/masters";
import { generated, optional, text } from "./formValues";
import { localDay } from "@boilerplate/ui-common";

export const itemFields = (
  t: TFunction,
  units: Uom[],
  groups: Category[],
  taxCodes: TaxCodeOption[] = [],
  hsnCodes: HsnCodeOption[] = [],
): SchemaFieldSpec[] => [
  {
    key: "sku",
    label: t("inventory.items.sku"),
    placeholder: t("inventory.generated"),
  },
  { key: "name", label: t("inventory.name"), required: true },
  { key: "alias", label: t("inventory.items.alias") },
  { key: "barcode", label: t("inventory.items.barcode") },
  {
    key: "kind",
    label: t("inventory.items.kind"),
    type: "select",
    required: true,
    options: ITEM_KINDS.map((k) => ({
      value: k,
      label: t(`inventory.items.kinds.${k}`),
    })),
  },
  {
    key: "categoryId",
    label: t("inventory.items.category"),
    type: "select",
    options: [
      { value: "", label: t("inventory.none") },
      ...groups.map((c) => ({ value: c.id, label: c.name })),
    ],
  },
  {
    key: "baseUomId",
    label: t("inventory.items.unit"),
    type: "select",
    required: true,
    options: [
      { value: "", label: t("inventory.none") },
      ...units.map((u) => ({ value: u.id, label: `${u.code} ${u.name}` })),
    ],
  },
  { key: "isStocked", label: t("inventory.items.stocked"), type: "checkbox" },
  {
    key: "tracking",
    label: t("inventory.items.tracking"),
    type: "select",
    options: ITEM_TRACKING.map((k) => ({
      value: k,
      label: t(`inventory.items.trackings.${k}`),
    })),
  },
  { key: "hasExpiry", label: t("inventory.items.hasExpiry"), type: "checkbox" },
  {
    key: "purchasePriceMinor",
    label: t("inventory.items.purchasePrice"),
    type: "number",
  },
  {
    key: "salePriceMinor",
    label: t("inventory.items.salePrice"),
    type: "number",
  },
  {
    key: "reorderLevel",
    label: t("inventory.items.reorderLevel"),
    type: "number",
  },
  {
    key: "reorderQty",
    label: t("inventory.items.reorderQty"),
    type: "number",
  },
  {
    key: "hsnCodeId",
    label: t("inventory.items.hsnSac"),
    type: "select",
    options: [
      { value: "", label: t("inventory.none") },
      ...hsnCodes.map((h) => ({
        value: h.id,
        label: `${h.kind.toUpperCase()} ${h.code}${h.description ? ` — ${h.description}` : ""}`,
      })),
    ],
  },
  {
    key: "taxCodeId",
    label: t("inventory.items.taxCode"),
    type: "select",
    options: [
      { value: "", label: t("inventory.none") },
      ...taxCodes.map((tc) => ({
        value: tc.id,
        label: `${tc.code} — ${tc.name}`,
      })),
    ],
  },
  {
    key: "effectiveFrom",
    label: t("inventory.history.effectiveFrom"),
    type: "text",
    placeholder: "YYYY-MM-DD",
  },
  {
    key: "priceIncludesTax",
    label: t("inventory.items.priceIncludesTax"),
    type: "checkbox",
  },
  {
    key: "description",
    label: t("inventory.description"),
    type: "textarea",
    maxLength: 2000,
  },
  { key: "isActive", label: t("inventory.active"), type: "checkbox" },
];

export const itemInitial = (r: Item | null) => ({
  sku: r?.sku ?? "",
  name: r?.name ?? "",
  alias: r?.alias ?? "",
  barcode: r?.barcode ?? "",
  kind: r?.kind ?? ITEM_KINDS[0],
  categoryId: r?.categoryId ?? "",
  baseUomId: r?.baseUomId ?? "",
  isStocked: String(r?.isStocked ?? true),
  tracking: r?.tracking ?? "none",
  hasExpiry: String(r?.hasExpiry ?? false),
  purchasePriceMinor: r?.purchasePriceMinor ?? "",
  salePriceMinor: r?.salePriceMinor ?? "",
  reorderLevel: r?.reorderLevel ?? "",
  reorderQty: r?.reorderQty ?? "",
  hsnCodeId: r?.hsnCodeId ?? "",
  taxCodeId: r?.taxCodeId ?? "",
  effectiveFrom: localDay(),
  priceIncludesTax: String(r?.priceIncludesTax ?? false),
  description: r?.description ?? "",
  isActive: String(r?.isActive ?? true),
});

export const itemBody = (v: Record<string, unknown>) => ({
  sku: generated(v, "sku"),
  name: text(v, "name"),
  alias: optional(v, "alias"),
  barcode: optional(v, "barcode"),
  kind: text(v, "kind"),
  categoryId: optional(v, "categoryId"),
  baseUomId: text(v, "baseUomId"),
  // A service is never held in stock, whatever the box says.
  isStocked: v.kind === "goods" && v.isStocked === true,
  // Expiry dates are kept for batch items only.
  tracking: text(v, "tracking") || "none",
  hasExpiry: v.tracking === "batch" && v.hasExpiry === true,
  purchasePriceMinor: optional(v, "purchasePriceMinor"),
  salePriceMinor: optional(v, "salePriceMinor"),
  reorderLevel: optional(v, "reorderLevel"),
  reorderQty: optional(v, "reorderQty"),
  hsnCodeId: optional(v, "hsnCodeId"),
  taxCodeId: optional(v, "taxCodeId"),
  effectiveFrom: optional(v, "effectiveFrom"),
  priceIncludesTax: v.priceIncludesTax === true,
  description: optional(v, "description"),
  isActive: v.isActive === true,
});
