export const ASSETS_FEATURE_KEY = "assets";

export const ASSETS_RESOURCES = [
  "categories",
  "assets",
  "depreciation",
  "disposals",
  "reports",
  "settings",
] as const;
export type AssetsResource = (typeof ASSETS_RESOURCES)[number];

/** `run` posts a depreciation run and `dispose` retires an asset: both post to the books, so admins only. */
export const ASSETS_ACTIONS = ["read", "create", "update", "delete", "run", "dispose"] as const;
export type AssetsAction = (typeof ASSETS_ACTIONS)[number];

/** `assets:<resource>:<action>` */
export const assetsPermission = (resource: AssetsResource, action: AssetsAction) =>
  `assets:${resource}:${action}` as const;

/** Members and viewers read the register and its reports; everything that changes it or posts is an admin's. */
export const ASSETS_ROLE_PERMISSIONS = {
  admin: ["assets:*"],
  member: ASSETS_RESOURCES.map((r) => assetsPermission(r, "read")),
  viewer: ASSETS_RESOURCES.map((r) => assetsPermission(r, "read")),
} as const;

/** How an asset loses value: an equal amount a day, or a share of what is left. */
export const DEPRECIATION_METHODS = ["slm", "wdv"] as const;
export type DepreciationMethod = (typeof DEPRECIATION_METHODS)[number];

export const ASSET_STATUSES = ["draft", "active", "disposed"] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

export const DISPOSAL_METHODS = ["sale", "scrap", "donation", "write_off"] as const;
export type DisposalMethod = (typeof DISPOSAL_METHODS)[number];
