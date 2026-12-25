import { createHash } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
} from '@nestjs/common';
import {
  and,
  eq,
  inArray,
  isNotNull,
  isNull,
  notInArray,
  or,
  type SQL,
} from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { TaxService } from '../accounting';
import { StockService } from '../inventory';
import { BillsService } from './bills.service';
import { inBranches } from './branch';
import {
  minorOf,
  unitAndDiscount,
  type StoreLine,
  shopState,
} from './domain/store-order';
import type { StoreOrderStatus } from './domain/store-status';
import type { BillPreviewDto, CreateBillDto } from './dto/retail.dto';
import type { StoreOrderListDto } from './dto/store.dto';
import { retailBill } from './entities/retail';
import { retailStoreConnection, retailStoreOrder } from './entities/store';
import { fullyReturned, returnedMinor } from './returned';

type Order = typeof retailStoreOrder.$inferSelect;
type Store = typeof retailStoreConnection.$inferSelect;

const statusOf = (o: Order, returned: boolean): StoreOrderStatus => {
  if (o.billId)
    return (o.cancelled || o.partRefunded) && !returned
      ? 'return_needed'
      : 'billed';
  if (o.cancelled) return 'cancelled';
  if (o.ignored) return 'ignored';
  return o.paid ? 'ready' : 'unpaid';
};

/** The same reading as `statusOf`, as a filter; `owed` are the orders whose goods are still to come back. */
function inStatus(status: StoreOrderStatus, owed: string[]): SQL[] {
  const t = retailStoreOrder;
  const unbilled = [isNull(t.billId), eq(t.cancelled, false)];
  const waiting = [...unbilled, eq(t.ignored, false)];
  switch (status) {
    case 'billed':
      return [
        isNotNull(t.billId),
        ...(owed.length ? [notInArray(t.id, owed)] : []),
      ];
    case 'return_needed':
      return [inArray(t.id, owed)];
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
    private readonly access: BranchAccessService,
  ) {}

  async list(tenant: TenantContext, q: StoreOrderListDto) {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const stores = await db
        .select()
        .from(retailStoreConnection)
        .where(and(...inBranches(retailStoreConnection.branchId, scope)));
      const mine = inArray(
        retailStoreOrder.connectionId,
        stores.map((s) => s.id),
      );
      // Billed orders the shop has since cancelled or refunded, and whether the goods have come back.
      const flagged = await db
        .select()
        .from(retailStoreOrder)
        .where(
          and(
            mine,
            isNotNull(retailStoreOrder.billId),
            or(
              eq(retailStoreOrder.cancelled, true),
              eq(retailStoreOrder.partRefunded, true),
            ),
          ),
        );
      const returned = await this.returnedOrders(db, flagged);
      const owed = flagged.filter((o) => !returned.has(o.id)).map((o) => o.id);
      const page = await listAndCount(db, retailStoreOrder, q, LIST, [
        mine,
        ...(q.status ? inStatus(q.status, owed) : []),
      ]);
      const names = new Map(stores.map((s) => [s.id, s.name]));
      return {
        ...page,
        rows: page.rows.map((o) => ({
          id: o.id,
          store: names.get(o.connectionId) ?? '',
          number: o.number,
          orderedOn: o.orderedOn,
          currency: o.content.currency,
          total: o.content.total,
          status: statusOf(o, returned.has(o.id)),
          problem: o.problem,
          billId: o.billId,
        })),
      };
    });
  }

  /** A cancelled order needs its whole bill back; a partly refunded one, at least something of it. */
  private async returnedOrders(db: NodePgDatabase, orders: Order[]) {
    const ids = orders.flatMap((o) => o.billId ?? []);
    if (!ids.length) return new Set<string>();
    const reversed = await db
      .select({ id: retailBill.id })
      .from(retailBill)
      .where(
        and(inArray(retailBill.id, ids), eq(retailBill.status, 'returned')),
      );
    const whole = new Set([
      ...reversed.map((b) => b.id),
      ...(await fullyReturned(db, 'sale', ids)),
    ]);
    const some = await returnedMinor(db, ids);
    return new Set(
      orders
        .filter(
          (o) => whole.has(o.billId!) || (!o.cancelled && some.has(o.billId!)),
        )
        .map((o) => o.id),
    );
  }

  async ignore(tenant: TenantContext, id: string) {
    const { order } = await this.find(tenant, id);
    if (order.billId) throw new ConflictException('This order is billed');
    await this.set(tenant, id, { ignored: true });
    return { status: 'ignored' };
  }

  /** Posts the bill for an order, or records why it cannot be. */
  async bill(tenant: TenantContext, id: string, billDate?: string) {
    const { order, store } = await this.find(tenant, id);
    if (order.billId) return { billId: order.billId };
    this.assertBillable(order);
    try {
      const jurisdiction = await this.taxes.regionOfAddress(
        tenant,
        order.content.country,
        shopState(order.content.country, order.content.state),
      );
      // The day it is raised, not the day it was ordered: that period may since be locked.
      const draft = await this.draft(
        tenant,
        order,
        store,
        billDate ?? new Date().toISOString().slice(0, 10),
      );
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
    billDate: string,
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
      billDate,
      priceInclusive: content.taxIncluded,
      ...(store.branchId ? { branchId: store.branchId } : {}),
      ...(store.warehouseId ? { warehouseId: store.warehouseId } : {}),
      lines,
    };
  }

  private async find(tenant: TenantContext, id: string) {
    const scope = await this.access.scope(tenant);
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ order: retailStoreOrder, store: retailStoreConnection })
        .from(retailStoreOrder)
        .innerJoin(
          retailStoreConnection,
          eq(retailStoreConnection.id, retailStoreOrder.connectionId),
        )
        .where(
          and(
            eq(retailStoreOrder.id, id),
            ...inBranches(retailStoreConnection.branchId, scope),
          ),
        ),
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
