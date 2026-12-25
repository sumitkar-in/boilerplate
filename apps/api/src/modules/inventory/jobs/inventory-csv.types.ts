import type { TenantContext } from '../../../core/tenants/tenant-context';

export const INVENTORY_CSV_QUEUE = 'inventory-csv';

export const INVENTORY_CSV_RESOURCES = [
  'categories',
  'items',
  'opening-stock',
  'stock-on-hand',
] as const;
export type InventoryCsvResource = (typeof INVENTORY_CSV_RESOURCES)[number];

export const INVENTORY_CSV_LIMITS = {
  exportPageSize: 1000,
  maxImportRows: 50_000,
  maxReportedErrors: 50,
  maxCsvChars: 20 * 1024 * 1024,
  jobRetentionSeconds: 24 * 60 * 60,
  concurrency: 2,
} as const;

export const INVENTORY_CSV_PERMISSION: Record<
  InventoryCsvResource,
  'categories' | 'items' | 'documents' | 'reports'
> = {
  categories: 'categories',
  items: 'items',
  'opening-stock': 'documents',
  'stock-on-hand': 'reports',
};

export const INVENTORY_CSV_COLUMNS: Record<
  InventoryCsvResource,
  { export: readonly string[]; import: readonly string[] }
> = {
  categories: {
    export: ['code', 'name', 'parentCode', 'description', 'isActive'],
    import: ['code', 'name', 'parentCode', 'description', 'isActive'],
  },
  items: {
    export: [
      'sku',
      'name',
      'alias',
      'kind',
      'categoryCode',
      'baseUomCode',
      'isStocked',
      'purchasePriceMinor',
      'salePriceMinor',
      'reorderLevel',
      'reorderQty',
      'isActive',
    ],
    import: [
      'sku',
      'name',
      'alias',
      'kind',
      'categoryCode',
      'baseUomCode',
      'isStocked',
      'purchasePriceMinor',
      'salePriceMinor',
      'reorderLevel',
      'reorderQty',
      'isActive',
    ],
  },
  'opening-stock': {
    export: [],
    import: [
      'sku',
      'warehouseCode',
      'date',
      'quantity',
      'unitCostMinor',
      'amountMinor',
      // Needed only until the stock has a currency.
      'currency',
    ],
  },
  'stock-on-hand': {
    export: ['sku', 'item', 'warehouse', 'quantity', 'valueMinor', 'currency'],
    import: [],
  },
};

export interface InventoryCsvTenant {
  tenantId: string;
  tenantSlug: string;
  schemaName: string;
  userId: string;
  role: TenantContext['role'];
  roleKey: string;
  sessionType: TenantContext['sessionType'];
  isSuperAdmin: boolean;
  /** Sets do not survive the queue. */
  permissions: string[];
  enabledFeatures: string[];
}

export type InventoryCsvJobData =
  | {
      kind: 'export';
      tenant: InventoryCsvTenant;
      resource: InventoryCsvResource;
      query: Record<string, unknown>;
    }
  | {
      kind: 'import';
      tenant: InventoryCsvTenant;
      resource: InventoryCsvResource;
      csv: string;
    };

export interface InventoryCsvExportResult {
  key: string;
  filename: string;
  rows: number;
}

export interface InventoryCsvImportResult {
  imported: number;
  skipped: number;
  errors: Array<{ row: number; message: string }>;
}
