export const RETAIL_TABS = [
  "counter",
  "pos",
  "bills",
  "advances",
  "sales-returns",
  "purchases",
  "grns",
  "purchase-returns",
  "reports",
  "settings",
] as const;
export type RetailTab = (typeof RETAIL_TABS)[number];
