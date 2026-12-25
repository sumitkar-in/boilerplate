export const RETAIL_FEATURE_KEY = "retail";

export const RETAIL_RESOURCES = [
  "bills",
  "purchases",
  "grns",
  "reports",
  "settings",
] as const;
export type RetailResource = (typeof RETAIL_RESOURCES)[number];

/** `return` takes a bill back (stock and money): it posts to the books, so admins only. `approve` allows a discount above a cashier's limit. */
export const RETAIL_ACTIONS = ["read", "create", "update", "delete", "return", "approve"] as const;
export type RetailAction = (typeof RETAIL_ACTIONS)[number];

/** `retail:<resource>:<action>` */
export const retailPermission = (resource: RetailResource, action: RetailAction) =>
  `retail:${resource}:${action}` as const;

/** Members work the counter and the receiving bay; settings and returns stay with admins. */
export const RETAIL_ROLE_PERMISSIONS = {
  admin: ["retail:*"],
  member: [
    ...RETAIL_RESOURCES.map((r) => retailPermission(r, "read")),
    retailPermission("bills", "create"),
    retailPermission("purchases", "create"),
    retailPermission("grns", "create"),
    retailPermission("reports", "create"),
  ],
  viewer: RETAIL_RESOURCES.map((r) => retailPermission(r, "read")),
} as const;

export const RETAIL_BILL_STATUSES = ["posted", "returned"] as const;
export type RetailBillStatus = (typeof RETAIL_BILL_STATUSES)[number];

/** A purchase entry is open until goods arrive, then partly received, then received. */
export const RETAIL_PURCHASE_STATUSES = ["open", "partly_received", "received"] as const;
export type RetailPurchaseStatus = (typeof RETAIL_PURCHASE_STATUSES)[number];
