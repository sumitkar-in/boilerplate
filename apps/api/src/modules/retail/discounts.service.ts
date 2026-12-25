import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { and, desc, eq, gt, isNotNull, isNull, ne } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { currency, type RoundingMode } from '../../core/money';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { UsersService } from '../../core/users/users.service';
import { InventoryPort, StockService } from '../inventory';
import { discountBp, onBillBasis } from './domain/discount-limit';
import { lineAmount } from './domain/retail';
import type { BillPreviewDto } from './dto/retail.dto';
import { retailDiscountApproval as approval } from './entities/discount';
import { PricesService } from './prices.service';
import { hashOf } from './return-store';
import { RetailSettingsService } from './settings.service';

export type Priced = {
  currency: string;
  priceInclusive: boolean;
  total: bigint;
  taxLines?: ReadonlyArray<{ itemNo: number; rateBp: number }>;
};
type Settings = Awaited<ReturnType<RetailSettingsService['read']>>;

const limitOf = (tenant: TenantContext, cfg: Settings): number | null => {
  if (tenant.role === 'owner' || tenant.isSuperAdmin) return null;
  return tenant.role === 'admin'
    ? cfg.adminDiscountLimitBp
    : cfg.memberDiscountLimitBp;
};

/** What makes two bills the same bill for an approval. Payments and retry keys are not part of it. */
const fingerprint = (dto: BillPreviewDto & { partyId?: string }) =>
  hashOf({
    partyId: dto.partyId ?? null,
    billDate: dto.billDate,
    inclusive: dto.priceInclusive ?? null,
    off: dto.billDiscountMinor ?? '0',
    lines: dto.lines.map((l) => [
      l.itemId,
      l.quantity,
      l.unitPriceMinor,
      l.discountMinor ?? '0',
    ]),
  });

/** Discount limits by role, and a manager's one-time approval of a bill that passes them. */
@Injectable()
export class DiscountsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly settings: RetailSettingsService,
    private readonly stock: StockService,
    private readonly inventory: InventoryPort,
    private readonly prices: PricesService,
    private readonly users: UsersService,
  ) {}

  /** Measured against the item's standard or special price, so that editing a price is a discount too. */
  async assess(
    db: NodePgDatabase,
    tenant: TenantContext,
    dto: BillPreviewDto & { partyId?: string },
    priced: Priced,
    cfg: Settings,
  ) {
    const limitBp = limitOf(tenant, cfg);
    if (limitBp === null) return { discountBp: 0, limitBp, over: false };
    const ids = dto.lines.map((l) => l.itemId);
    const facts = await this.stock.itemFacts(db, ids);
    const { prices: special } = await this.prices.pricesWithin(
      db,
      { partyId: dto.partyId, branchId: dto.branchId },
      ids,
      dto.billDate,
    );
    const amount = (quantity: string, minor: bigint) =>
      lineAmount(
        quantity,
        minor,
        currency(priced.currency),
        cfg.roundingMode as RoundingMode,
      );
    const lines: Array<{ list: bigint; net: bigint }> = [];
    for (const [i, l] of dto.lines.entries()) {
      const entered = BigInt(l.unitPriceMinor);
      const quoted = special[l.itemId] ?? facts.get(l.itemId)?.salePriceMinor;
      let unit = entered;
      if (quoted != null) {
        const tax = await this.inventory.effectiveTaxCode(
          db,
          l.itemId,
          dto.billDate,
        );
        const rateBp = (priced.taxLines ?? [])
          .filter((t) => t.itemNo === i + 1)
          .reduce((sum, t) => sum + t.rateBp, 0);
        unit = onBillBasis(
          BigInt(quoted),
          tax?.priceIncludesTax ?? false,
          priced.priceInclusive,
          rateBp,
        );
      }
      lines.push({
        list: amount(l.quantity, unit),
        net: amount(l.quantity, entered) - BigInt(l.discountMinor ?? '0'),
      });
    }
    const bp = discountBp(lines, BigInt(dto.billDiscountMinor ?? '0'));
    return { discountBp: bp, limitBp, over: bp > limitBp };
  }

  /** Inside the bill's transaction: a bill over the limit needs an approval, which it uses up. */
  async enforce(
    tx: NodePgDatabase,
    tenant: TenantContext,
    dto: BillPreviewDto & { partyId?: string },
    priced: Priced,
    cfg: Settings,
  ) {
    const found = await this.assess(tx, tenant, dto, priced, cfg);
    if (!found.over) return;
    const [ready] = await tx
      .select({ id: approval.id })
      .from(approval)
      .where(
        and(
          eq(approval.requestedBy, tenant.userId),
          eq(approval.billHash, fingerprint(dto)),
          eq(approval.totalMinor, priced.total),
          isNotNull(approval.approvedBy),
          isNull(approval.usedAt),
          gt(approval.expiresAt, new Date()),
        ),
      )
      .limit(1)
      .for('update');
    if (!ready)
      throw new ConflictException(
        `A discount of ${found.discountBp / 100}% is above your limit of ${found.limitBp! / 100}%. Ask a manager to approve it.`,
      );
    await tx
      .update(approval)
      .set({ usedAt: new Date() })
      .where(eq(approval.id, ready.id));
  }

  request(
    tenant: TenantContext,
    dto: BillPreviewDto & { partyId?: string },
    priced: Priced,
  ) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const cfg = await this.settings.read(db);
      const found = await this.assess(db, tenant, dto, priced, cfg);
      if (!found.over)
        throw new BadRequestException('This bill is within your limit');
      const [row] = await db
        .insert(approval)
        .values({
          billHash: fingerprint(dto),
          discountBp: found.discountBp,
          totalMinor: priced.total,
          currency: priced.currency,
          requestedBy: tenant.userId,
        })
        .returning({ id: approval.id });
      return { id: row.id, discountBp: found.discountBp };
    });
  }

  /** Requests of the last day that nobody has decided, newest first. */
  async pending(tenant: TenantContext) {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(approval)
        .where(and(isNull(approval.approvedBy), gt(approval.createdAt, since)))
        .orderBy(desc(approval.createdAt))
        .limit(50),
    );
    const names = await this.users.namesOf(rows.map((r) => r.requestedBy));
    return rows.map((r) => ({
      id: r.id,
      discountBp: r.discountBp,
      totalMinor: r.totalMinor.toString(),
      currency: r.currency,
      requestedBy: names.get(r.requestedBy) ?? '',
      createdAt: r.createdAt,
    }));
  }

  approve(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const cfg = await this.settings.read(db);
      const [asked] = await db
        .select()
        .from(approval)
        .where(eq(approval.id, id));
      assertFound(asked, 'Approval request');
      const limit = limitOf(tenant, cfg);
      if (limit !== null && asked.discountBp > limit)
        throw new BadRequestException('This discount is above your own limit');
      const [row] = await db
        .update(approval)
        .set({
          approvedBy: tenant.userId,
          expiresAt: new Date(
            Date.now() + cfg.discountApprovalMinutes * 60_000,
          ),
        })
        .where(
          and(
            eq(approval.id, id),
            isNull(approval.approvedBy),
            ne(approval.requestedBy, tenant.userId),
          ),
        )
        .returning({ id: approval.id });
      if (!row)
        throw new ConflictException(
          'You cannot approve your own request, or it was already approved',
        );
      return row;
    });
  }
}
