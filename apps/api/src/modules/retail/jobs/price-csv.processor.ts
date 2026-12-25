import { Processor, WorkerHost } from '@nestjs/bullmq';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Job } from 'bullmq';
import { parseCsv, toCsv } from '../../../core/common/csv';
import { BranchAccessService } from '../../../core/org';
import {
  tenantContextStorage,
  type TenantContext,
} from '../../../core/tenants/tenant-context';
import { PartiesService } from '../../accounting';
import { InventoryPort } from '../../inventory';
import { CreatePriceDto } from '../dto/customer.dto';
import { PricesService } from '../prices.service';
import {
  PRICE_CSV_COLUMNS,
  PRICE_CSV_LIMITS,
  PRICE_CSV_QUEUE,
  type PriceCsvActor,
  type PriceCsvJob,
  type PriceCsvResult,
} from './price-csv.types';

const L = PRICE_CSV_LIMITS;

/** Worker-only (registered in WorkerModule). Each row goes through the same checks as the screen. */
@Processor(PRICE_CSV_QUEUE)
export class PriceCsvProcessor extends WorkerHost {
  constructor(
    private readonly prices: PricesService,
    private readonly parties: PartiesService,
    private readonly inventory: InventoryPort,
    private readonly access: BranchAccessService,
  ) {
    super();
  }

  process({ data }: Job<PriceCsvJob>): Promise<PriceCsvResult> {
    const tenant = this.context(data.actor);
    return tenantContextStorage.run(tenant, () =>
      data.kind === 'export'
        ? this.export(tenant)
        : this.import(tenant, data.csv),
    );
  }

  private context(a: PriceCsvActor): TenantContext {
    return {
      ...a,
      permissions: new Set(a.permissions),
      enabledFeatures: new Set(['retail']),
      isSuperAdmin: false,
      sessionType: 'tenant',
    };
  }

  private async export(tenant: TenantContext) {
    const scope = await this.access.scope(tenant);
    const [items, parties] = await Promise.all([
      this.inventory.itemSkus(tenant),
      this.parties.codes(tenant),
    ]);
    const sku = new Map(items.map((i) => [i.id, i.sku]));
    const code = new Map(parties.map((p) => [p.id, p.code]));
    const rows: string[][] = [[...PRICE_CSV_COLUMNS]];
    for (let offset = 0; ; offset += L.exportPageSize) {
      const page = await this.prices.list(tenant, {
        limit: L.exportPageSize,
        offset,
      });
      for (const p of page.rows) {
        // Someone limited to some branches gets only those branches' prices and the general ones.
        if (p.branchId && scope && !scope.includes(p.branchId)) continue;
        rows.push([
          sku.get(p.itemId) ?? '',
          p.partyId ? (code.get(p.partyId) ?? '') : '',
          p.groupId ?? '',
          p.branchId ?? '',
          p.priceMinor,
          p.validFrom,
        ]);
      }
      if (page.rows.length < L.exportPageSize) break;
    }
    return { csv: toCsv(rows), rows: rows.length - 1 };
  }

  private async import(tenant: TenantContext, csv: string) {
    const [header = [], ...lines] = parseCsv(csv);
    const at = header.map((h) => h.trim().toLowerCase());
    const [items, parties] = await Promise.all([
      this.inventory.itemSkus(tenant),
      this.parties.codes(tenant),
    ]);
    const item = new Map(items.map((i) => [i.sku.toLowerCase(), i.id]));
    const party = new Map(parties.map((p) => [p.code.toLowerCase(), p.id]));
    const errors: Array<{ row: number; message: string }> = [];
    let imported = 0;
    for (const [i, line] of lines.slice(0, L.maxImportRows).entries()) {
      const col = (name: (typeof PRICE_CSV_COLUMNS)[number]) =>
        (line[at.indexOf(name.toLowerCase())] ?? '').trim();
      if (line.every((c) => !c.trim())) continue;
      try {
        const itemId = item.get(col('sku').toLowerCase());
        if (!itemId) throw new Error(`Unknown item SKU: ${col('sku')}`);
        const customer = col('customerCode');
        const partyId = customer
          ? party.get(customer.toLowerCase())
          : undefined;
        if (customer && !partyId)
          throw new Error(`Unknown customer code: ${customer}`);
        const dto = plainToInstance(CreatePriceDto, {
          itemId,
          partyId,
          groupId: col('groupId') || undefined,
          branchId: col('branchId') || undefined,
          priceMinor: col('priceMinor'),
          validFrom: col('validFrom'),
        });
        const [problem] = await validate(dto);
        if (problem) throw new Error(`Check ${problem.property}`);
        await this.prices.create(tenant, dto);
        imported += 1;
      } catch (e) {
        if (errors.length < L.maxReportedErrors)
          errors.push({
            row: i + 2,
            // A database message can carry other rows' values; only our own are passed on.
            message:
              e instanceof Error && !('query' in e)
                ? e.message
                : 'Could not be saved (perhaps already there)',
          });
      }
    }
    return { imported, errors };
  }
}
