export const RETAIL_TABS = [
  "counter",
  "pos",
  "bills",
  "customers",
  "prices",
  "advances",
  "sales-returns",
  "register",
  "suppliers",
  "purchases",
  "grns",
  "stock",
  "purchase-returns",
  "reports",
  "insights",
  "settings",
] as const;
export type RetailTab = (typeof RETAIL_TABS)[number];
