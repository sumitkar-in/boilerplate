import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { parseCsv, toCsv } from '../../../core/common/csv';
import { TenantDbService } from '../../../core/database/tenant-db.service';
import { StorageService } from '../../../core/storage/storage.service';
import type { TenantContext } from '../../../core/tenants/tenant-context';
import { CategoriesService } from '../categories.service';
import { ivCategory } from '../entities/category';
import { ivItem } from '../entities/item';
import { ivUom } from '../entities/uom';
import { ivWarehouse } from '../entities/warehouse';
import { ItemsService } from '../items.service';
import { StockQueryService } from '../stock-query.service';
import { StockService } from '../stock.service';
import {
  INVENTORY_CSV_COLUMNS,
  INVENTORY_CSV_LIMITS,
  INVENTORY_CSV_QUEUE,
  type InventoryCsvExportResult,
  type InventoryCsvImportResult,
  type InventoryCsvJobData,
  type InventoryCsvTenant,
} from './inventory-csv.types';

const BOM = String.fromCharCode(0xfeff);
const L = INVENTORY_CSV_LIMITS;

const cell = (v: unknown): string => {
  if (v == null) return '';
  if (
    typeof v === 'string' ||
    typeof v === 'number' ||
    typeof v === 'boolean' ||
    typeof v === 'bigint'
  ) {
    return String(v);
  }
  return JSON.stringify(v);
};

/** Worker-only consumer (registered in WorkerModule, never in the API process). */
/** The caller's rights and the company's features as they were when the job was queued. */
function contextOf(t: InventoryCsvTenant): TenantContext {
  return {
    ...t,
    permissions: new Set(t.permissions),
    enabledFeatures: new Set(t.enabledFeatures),
  };
}

@Processor(INVENTORY_CSV_QUEUE, { concurrency: L.concurrency })
export class InventoryCsvProcessor extends WorkerHost {
  private readonly logger = new Logger(InventoryCsvProcessor.name);

  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly storage: StorageService,
    private readonly categories: CategoriesService,
    private readonly items: ItemsService,
    private readonly stock: StockService,
    private readonly query: StockQueryService,
  ) {
    super();
  }

  async process(
    job: Job<InventoryCsvJobData>,
  ): Promise<InventoryCsvExportResult | InventoryCsvImportResult> {
    if (job.data.kind === 'export') {
      return this.export(job.data, job);
    }
    if (job.data.kind === 'import') {
      return this.import(job.data, job);
    }
    throw new Error(`Unknown job on ${INVENTORY_CSV_QUEUE}`);
  }

  private async export(
    data: Extract<InventoryCsvJobData, { kind: 'export' }>,
    job: Job<InventoryCsvJobData>,
  ): Promise<InventoryCsvExportResult> {
    const { resource, query } = data;
    const tenant = contextOf(data.tenant);
    const columns = INVENTORY_CSV_COLUMNS[resource].export;
    const rows: string[][] = [[...columns]];

    if (resource === 'categories') {
      for (let offset = 0; ; offset += L.exportPageSize) {
        const page = await this.categories.findAll(tenant, {
          ...query,
          limit: L.exportPageSize,
          offset,
        });
        for (const r of page.rows as Array<Record<string, unknown>>) {
          rows.push(columns.map((c) => cell(r[c])));
        }
        if (page.rows.length < L.exportPageSize) break;
      }
    } else if (resource === 'items') {
      for (let offset = 0; ; offset += L.exportPageSize) {
        const page = await this.items.findAll(tenant, {
          ...query,
          limit: L.exportPageSize,
          offset,
        });
        for (const r of page.rows as Array<Record<string, unknown>>) {
          rows.push(columns.map((c) => cell(r[c])));
        }
        if (page.rows.length < L.exportPageSize) break;
      }
    } else if (resource === 'stock-on-hand') {
      for (let offset = 0; ; offset += L.exportPageSize) {
        const page = await this.query.onHand(tenant, {
          limit: L.exportPageSize,
          offset,
          itemId: typeof query.itemId === 'string' ? query.itemId : undefined,
          warehouseId:
            typeof query.warehouseId === 'string'
              ? query.warehouseId
              : undefined,
        });
        for (const r of page.rows as Array<Record<string, unknown>>) {
          rows.push(columns.map((c) => cell(r[c])));
        }
        if (page.rows.length < L.exportPageSize) break;
      }
    }

    const filename = `inventory-${resource}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.csv`;
    const uploaded = await this.storage.uploadFile({
      tenantId: job.data.tenant.tenantId,
      path: `exports/${filename}`,
      content: Buffer.from(`${BOM}${toCsv(rows)}`, 'utf8'),
      contentType: 'text/csv',
    });
    await job.updateProgress(100);
    return { key: uploaded.key, filename, rows: rows.length - 1 };
  }

  private async import(
    data: Extract<InventoryCsvJobData, { kind: 'import' }>,
    job: Job<InventoryCsvJobData>,
  ): Promise<InventoryCsvImportResult> {
    const { resource, csv } = data;
    const tenant = contextOf(data.tenant);
    const parsed = parseCsv(csv);
    const errors: Array<{ row: number; message: string }> = [];
    let imported = 0;
    let skipped = 0;

    if (parsed.length < 2) {
      return { imported: 0, skipped: 0, errors: [] };
    }
    // Refused whole: taking the first rows only would look like the file had gone in.
    if (parsed.length - 1 > L.maxImportRows)
      throw new Error(
        `The file has more than ${L.maxImportRows} rows; split it and import each part`,
      );
    const headers = parsed[0].map((h) => h.trim().toLowerCase());
    const dataRows = parsed.slice(1);

    const col = (row: string[], name: string) => {
      const idx = headers.indexOf(name.toLowerCase());
      return idx >= 0 ? (row[idx] ?? '').trim() : '';
    };

    const lookups = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [cats, uoms, whs, items] = await Promise.all([
        db.select().from(ivCategory),
        db.select().from(ivUom),
        db.select().from(ivWarehouse),
        db.select().from(ivItem),
      ]);
      return {
        catByCode: new Map(cats.map((c) => [c.code.toLowerCase(), c])),
        uomByCode: new Map(uoms.map((u) => [u.code.toLowerCase(), u])),
        whByCode: new Map(whs.map((w) => [w.code.toLowerCase(), w])),
        itemBySku: new Map(items.map((i) => [i.sku.toLowerCase(), i])),
      };
    });

    for (let i = 0; i < dataRows.length; i++) {
      const r = dataRows[i];
      const rowNo = i + 2;
      try {
        if (resource === 'categories') {
          const code = col(r, 'code');
          const name = col(r, 'name');
          if (!name) throw new Error('name is required');
          if (code && lookups.catByCode.has(code.toLowerCase())) {
            skipped += 1;
            continue;
          }
          const parentCode = col(r, 'parentCode');
          const parentId = parentCode
            ? lookups.catByCode.get(parentCode.toLowerCase())?.id
            : undefined;
          await this.categories.createFromDto(tenant, {
            code: code || undefined,
            name,
            parentId,
            description: col(r, 'description') || undefined,
            isActive: col(r, 'isActive') !== 'false',
          });
          imported += 1;
        } else if (resource === 'items') {
          const sku = col(r, 'sku');
          const name = col(r, 'name');
          const uomCode = col(r, 'baseUomCode');
          if (!name || !uomCode) {
            throw new Error('name and baseUomCode are required');
          }
          if (sku && lookups.itemBySku.has(sku.toLowerCase())) {
            skipped += 1;
            continue;
          }
          const uom = lookups.uomByCode.get(uomCode.toLowerCase());
          if (!uom) throw new Error(`Unknown UoM code: ${uomCode}`);
          const catCode = col(r, 'categoryCode');
          const categoryId = catCode
            ? lookups.catByCode.get(catCode.toLowerCase())?.id
            : undefined;
          const kind = col(r, 'kind') === 'service' ? 'service' : 'goods';
          await this.items.createFromDto(tenant, {
            sku: sku || undefined,
            name,
            alias: col(r, 'alias') || undefined,
            kind,
            categoryId,
            baseUomId: uom.id,
            isStocked: kind === 'goods' && col(r, 'isStocked') !== 'false',
            purchasePriceMinor: col(r, 'purchasePriceMinor') || undefined,
            salePriceMinor: col(r, 'salePriceMinor') || undefined,
            reorderLevel: col(r, 'reorderLevel') || undefined,
            reorderQty: col(r, 'reorderQty') || undefined,
            isActive: col(r, 'isActive') !== 'false',
          });
          imported += 1;
        } else if (resource === 'opening-stock') {
          const sku = col(r, 'sku');
          const warehouseCode = col(r, 'warehouseCode');
          const date = col(r, 'date') || new Date().toISOString().slice(0, 10);
          const qtyStr = col(r, 'quantity');
          const unitCostStr = col(r, 'unitCostMinor');
          const amountStr = col(r, 'amountMinor');
          const item = lookups.itemBySku.get(sku.toLowerCase());
          if (!item) throw new Error(`Unknown item SKU: ${sku}`);
          const wh = lookups.whByCode.get(warehouseCode.toLowerCase());
          if (!wh) throw new Error(`Unknown warehouse code: ${warehouseCode}`);
          const qty = BigInt(qtyStr);
          const unitCost = BigInt(unitCostStr);
          const amount = BigInt(amountStr);
          // I-14 exact-amount integrity check: amount = qty * unitCost
          if (qty * unitCost !== amount) {
            throw new Error(
              `Exact amount mismatch: ${qty} * ${unitCost} != ${amount}`,
            );
          }
          await this.stock.post(tenant, 'opening', {
            documentDate: date,
            currency: col(r, 'currency').toUpperCase() || undefined,
            narration: `CSV opening stock ${sku}`,
            idempotencyKey: `csv-opening:${job.id}:${rowNo}`,
            lines: [
              {
                itemId: item.id,
                warehouseId: wh.id,
                quantity: qtyStr,
                unitCostMinor: unitCostStr,
              },
            ],
          });
          imported += 1;
        }
      } catch (e) {
        if (errors.length < L.maxReportedErrors) {
          errors.push({
            row: rowNo,
            message: e instanceof Error ? e.message : 'Invalid row',
          });
        }
      }
    }

    await job.updateProgress(100);
    return { imported, skipped, errors };
  }
}
