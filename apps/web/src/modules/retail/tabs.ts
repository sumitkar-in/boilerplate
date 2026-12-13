export const RETAIL_TABS = [
  "counter",
  "pos",
  "bills",
  "purchases",
  "grns",
  "reports",
  "settings",
] as const;
export type RetailTab = (typeof RETAIL_TABS)[number];
