import { createHash } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
} from '@nestjs/common';
import { eq, isNotNull, isNull, not, or, type SQL } from 'drizzle-orm';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { TaxService } from '../accounting';
import { StockService } from '../inventory';
import { BillsService } from './bills.service';
import { minorOf, unitAndDiscount, type StoreLine } from './domain/store-order';
import type { StoreOrderStatus } from './domain/store-status';
import type { BillPreviewDto, CreateBillDto } from './dto/retail.dto';
import type { StoreOrderListDto } from './dto/store.dto';
import { retailStoreConnection, retailStoreOrder } from './entities/store';

type Order = typeof retailStoreOrder.$inferSelect;
type Store = typeof retailStoreConnection.$inferSelect;

const statusOf = (o: Order): StoreOrderStatus => {
  if (o.billId)
    return o.cancelled || o.partRefunded ? 'return_needed' : 'billed';
  if (o.cancelled) return 'cancelled';
  if (o.ignored) return 'ignored';
  return o.paid ? 'ready' : 'unpaid';
};

/** The same reading as `statusOf`, as a filter. */
function inStatus(status: StoreOrderStatus): SQL[] {
  const t = retailStoreOrder;
  const unbilled = [isNull(t.billId), eq(t.cancelled, false)];
  const waiting = [...unbilled, eq(t.ignored, false)];
  const returned = or(eq(t.cancelled, true), eq(t.partRefunded, true))!;
  switch (status) {
    case 'billed':
      return [isNotNull(t.billId), not(returned)];
    case 'return_needed':
      return [isNotNull(t.billId), returned];
    case 'cancelled':
      return [isNull(t.billId), eq(t.cancelled, true)];
    case 'ignored':
      return [...unbilled, eq(t.ignored, true)];
    case 'ready':
      return [...waiting, eq(t.paid, true)];
    case 'unpaid':
      return [...waiting, eq(t.paid, false)];
  }
}

const LIST: ListQueryConfig = {
  fields: {
    number: retailStoreOrder.number,
    orderedOn: retailStoreOrder.orderedOn,
    receivedAt: retailStoreOrder.receivedAt,
  },
  searchFields: ['number'],
  defaultSort: { field: 'receivedAt', direction: 'desc' },
};

/**
 * Orders waiting to become bills. A person raises each one, so the bill is posted with their rights, register
 * and branch, through the same path as the counter.
 */
@Injectable()
export class StoreOrdersService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly bills: BillsService,
    private readonly stock: StockService,
    private readonly taxes: TaxService,
  ) {}

  async list(tenant: TenantContext, q: StoreOrderListDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const page = await listAndCount(
        db,
        retailStoreOrder,
        q,
        LIST,
        q.status ? inStatus(q.status) : [],
      );
      const stores = new Map(
        (await db.select().from(retailStoreConnection)).map((s) => [
          s.id,
          s.name,
        ]),
      );
      return {
        ...page,
        rows: page.rows.map((o) => ({
          id: o.id,
          store: stores.get(o.connectionId) ?? '',
          number: o.number,
          orderedOn: o.orderedOn,
          currency: o.content.currency,
          total: o.content.total,
          status: statusOf(o),
          problem: o.problem,
          billId: o.billId,
        })),
      };
    });
  }

  async ignore(tenant: TenantContext, id: string) {
    const { order } = await this.find(tenant, id);
    if (order.billId) throw new ConflictException('This order is billed');
    await this.set(tenant, id, { ignored: true });
    return { status: 'ignored' };
  }

  /** Posts the bill for an order, or records why it cannot be. */
  async bill(tenant: TenantContext, id: string) {
    const { order, store } = await this.find(tenant, id);
    if (order.billId) return { billId: order.billId };
    this.assertBillable(order);
    try {
      const jurisdiction = await this.taxes.regionOfAddress(
        tenant,
        order.content.country,
        order.content.state,
      );
      const draft = await this.draft(tenant, order, store);
      const preview = await this.bills.preview(tenant, draft, jurisdiction);
      // Catches what the mapping gets wrong: tax, discounts, rounding.
      if (preview.currency !== order.content.currency)
        throw new BadRequestException(
          `The order is in ${order.content.currency}, the books in ${preview.currency}`,
        );
      const expected = minorOf(order.content.total, preview.currency);
      if (BigInt(preview.totalMinor) !== expected)
        throw new BadRequestException(
          `The bill would total ${preview.totalMinor} against the order's ${expected} (smallest units): check prices and tax on these items`,
        );
      const dto = {
        ...draft,
        payments: [
          {
            modeId: store.modeId,
            amountMinor: preview.totalMinor,
            reference: order.number.slice(0, 64),
          },
        ],
        idempotencyKey: `store:${order.id}`,
      } as CreateBillDto;
      const prepared = await this.bills.prepare(
        tenant,
        dto,
        false,
        jurisdiction,
      );
      this.bills.assertSettles(prepared.total, dto);
      // The bill and the link to it are one transaction, with the order held so that only one bill is raised.
      return await this.tenantDb.withTenantDb(tenant, (db) =>
        db.transaction(async (tx) => {
          const [held] = await tx
            .select()
            .from(retailStoreOrder)
            .where(eq(retailStoreOrder.id, id))
            .for('update');
          if (held.billId) return { billId: held.billId };
          this.assertBillable(held);
          if (held.changedAt.getTime() !== order.changedAt.getTime())
            throw new ConflictException('The order just changed: try again');
          const bill = await this.bills.createWithin(
            tenant,
            tx,
            dto,
            createHash('sha256').update(dto.idempotencyKey).digest('hex'),
            prepared,
            undefined,
            // The shop's discounts were agreed with the buyer before the bill.
            true,
          );
          await tx
            .update(retailStoreOrder)
            .set({
              billId: bill.id,
              problem: null,
              ignored: false,
              updatedAt: new Date(),
            })
            .where(eq(retailStoreOrder.id, id));
          return { billId: bill.id };
        }),
      );
    } catch (e) {
      if (e instanceof HttpException)
        await this.set(tenant, id, { problem: e.message.slice(0, 500) });
      throw e;
    }
  }

  private assertBillable(order: Order) {
    if (order.cancelled)
      throw new ConflictException('The shop cancelled or refunded this order');
    if (!order.paid)
      throw new ConflictException('The shop has not been paid for this order');
  }

  private async draft(
    tenant: TenantContext,
    order: Order,
    store: Store,
  ): Promise<BillPreviewDto> {
    const { content } = order;
    const money = (v: string) => {
      try {
        return minorOf(v, content.currency);
      } catch {
        throw new BadRequestException(
          `${v} cannot be written exactly in ${content.currency}`,
        );
      }
    };
    const ids = await this.tenantDb.withTenantDb(tenant, (db) =>
      this.stock.idsBySku(db, content.lines.map((l) => l.sku).filter(Boolean)),
    );
    const line = (l: StoreLine) => {
      const itemId = ids.get(l.sku.toLowerCase());
      if (!itemId)
        throw new BadRequestException(
          l.sku
            ? `No active item has the SKU ${l.sku}`
            : `"${l.name}" has no SKU in the shop`,
        );
      const { unit, off } = unitAndDiscount(
        money(l.gross),
        money(l.discount),
        l.quantity,
      );
      return {
        itemId,
        quantity: String(l.quantity),
        unitPriceMinor: unit.toString(),
        ...(off > 0n ? { discountMinor: off.toString() } : {}),
      };
    };
    const lines = content.lines.map(line);
    const shipping = money(content.shipping);
    if (shipping > 0n) {
      if (!store.shippingItemId)
        throw new BadRequestException(
          'The order has shipping charges: choose a shipping item for this shop',
        );
      lines.push({
        itemId: store.shippingItemId,
        quantity: '1',
        unitPriceMinor: shipping.toString(),
      });
    }
    return {
      billDate: order.orderedOn,
      priceInclusive: content.taxIncluded,
      ...(store.branchId ? { branchId: store.branchId } : {}),
      ...(store.warehouseId ? { warehouseId: store.warehouseId } : {}),
      lines,
    } as BillPreviewDto;
  }

  private async find(tenant: TenantContext, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ order: retailStoreOrder, store: retailStoreConnection })
        .from(retailStoreOrder)
        .innerJoin(
          retailStoreConnection,
          eq(retailStoreConnection.id, retailStoreOrder.connectionId),
        )
        .where(eq(retailStoreOrder.id, id)),
    );
    return assertFound(row, 'Online order');
  }

  private async set(
    tenant: TenantContext,
    id: string,
    values: Partial<typeof retailStoreOrder.$inferInsert>,
  ) {
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(retailStoreOrder)
        .set({ ...values, updatedAt: new Date() })
        .where(eq(retailStoreOrder.id, id)),
    );
  }
}
