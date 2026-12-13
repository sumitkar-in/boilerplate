/** Shared with Accounting > Masters. */
export const MASTER_TABS = ["items", "item-categories", "units"] as const;
/** Inventory's own screens; not shown under Accounting. */
export const STOCK_TABS = [
  "warehouses",
  "lots",
  "item-history",
  "stock-on-hand",
  "stock-documents",
  "stock-counts",
  "stock-transfers",
  "near-expiry",
  "reports",
  "settings",
] as const;
