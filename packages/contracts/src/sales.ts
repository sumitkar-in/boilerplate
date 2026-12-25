export const SALES_FEATURE_KEY = "sales";

export const SALES_DOCUMENT_KINDS = [
  "quotation",
  "proforma",
  "sales_order",
  "delivery_challan",
  "purchase_order",
] as const;
export type SalesDocumentKind = (typeof SALES_DOCUMENT_KINDS)[number];

export const SALES_DOCUMENT_STATUSES = ["open", "converted", "cancelled"] as const;
export type SalesDocumentStatus = (typeof SALES_DOCUMENT_STATUSES)[number];

/** What each kind can become. `bill` and `purchase` post in Retail. */
export const SALES_CONVERSIONS: Record<SalesDocumentKind, readonly string[]> = {
  quotation: ["proforma", "sales_order", "delivery_challan", "bill"],
  proforma: ["sales_order", "bill"],
  sales_order: ["delivery_challan", "bill"],
  delivery_challan: ["bill"],
  purchase_order: ["purchase"],
};

export const SALES_FREQUENCIES = ["daily", "weekly", "monthly"] as const;
export type SalesFrequency = (typeof SALES_FREQUENCIES)[number];

export const SALES_RESOURCES = ["documents", "recurring", "settings"] as const;
export type SalesResource = (typeof SALES_RESOURCES)[number];
export const SALES_ACTIONS = ["read", "create", "update", "convert"] as const;
export type SalesAction = (typeof SALES_ACTIONS)[number];

/** `sales:<resource>:<action>` */
export const salesPermission = (resource: SalesResource, action: SalesAction) =>
  `sales:${resource}:${action}` as const;

/** Members prepare documents; turning one into a bill, schedules and settings stay with admins. */
export const SALES_ROLE_PERMISSIONS = {
  admin: ["sales:*"],
  member: [
    ...SALES_RESOURCES.map((r) => salesPermission(r, "read")),
    salesPermission("documents", "create"),
    salesPermission("documents", "update"),
  ],
  viewer: SALES_RESOURCES.map((r) => salesPermission(r, "read")),
} as const;
