export const INVENTORY_FEATURE_KEY = "inventory";

/** Every resource the inventory module will expose, so role grants do not change PR by PR. */
export const INVENTORY_RESOURCES = [
  "items",
  "categories",
  "uoms",
  "warehouses",
  "documents",
  "transfers",
  "reports",
  "settings",
] as const;
export type InventoryResource = (typeof INVENTORY_RESOURCES)[number];

/**
 * `reverse` is separate from `create` (corrections are reversal documents, admin-only). `dispatch`, `receive`
 * and `cancel` are the transfer lifecycle steps: members move stock, only admins cancel.
 */
export const INVENTORY_ACTIONS = [
  "read",
  "create",
  "update",
  "delete",
  "reverse",
  "dispatch",
  "receive",
  "cancel",
] as const;
export type InventoryAction = (typeof INVENTORY_ACTIONS)[number];

/** `inventory:<resource>:<action>` */
export const inventoryPermission = (
  resource: InventoryResource,
  action: InventoryAction,
) => `inventory:${resource}:${action}` as const;

/**
 * Master data, settings, reversals and cancellations stay with admins. Members read everything and move stock:
 * they enter documents and create, dispatch and receive transfers. Viewers read.
 */
export const INVENTORY_ROLE_PERMISSIONS = {
  admin: ["inventory:*"],
  member: [
    ...INVENTORY_RESOURCES.map((r) => inventoryPermission(r, "read")),
    inventoryPermission("documents", "create"),
    inventoryPermission("transfers", "create"),
    inventoryPermission("transfers", "dispatch"),
    inventoryPermission("transfers", "receive"),
  ],
  viewer: INVENTORY_RESOURCES.map((r) => inventoryPermission(r, "read")),
} as const;

/** A good can be held in stock; a service never is. */
export const ITEM_KINDS = ["goods", "service"] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

/** How an item is followed through stock: not at all, by batch, or one serial or IMEI number per unit. */
export const ITEM_TRACKING = ["none", "batch", "serial", "imei"] as const;
export type ItemTracking = (typeof ITEM_TRACKING)[number];

/** The kinds of value a tenant-defined lot field holds. */
export const LOT_FIELD_KINDS = ["text", "number", "date"] as const;
export type LotFieldKind = (typeof LOT_FIELD_KINDS)[number];

/** The most decimal places a unit's quantities may have. Quantities are scaled integers. */
export const MAX_QTY_SCALE = 4;

/** What a warehouse is used for. `transit` is the system in-transit warehouse and cannot be chosen. */
export const WAREHOUSE_TYPES = [
  "main",
  "storage",
  "kitchen",
  "cold_storage",
  "transit",
] as const;
export type WarehouseType = (typeof WAREHOUSE_TYPES)[number];
/** The types a user may pick. */
export const WAREHOUSE_TYPES_CHOOSABLE = WAREHOUSE_TYPES.filter(
  (t) => t !== "transit",
);
