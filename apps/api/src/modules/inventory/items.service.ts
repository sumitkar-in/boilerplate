import { LotsService } from './lots.service';
import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import type { ItemTracking } from '@boilerplate/contracts';
import { and, count, desc, eq, inArray, lte, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantCrudService } from '../../core/common/crud/tenant-crud.service';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { NumberingService } from '../../core/numbering';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { CreateItemDto, ItemConversionDto } from './dto/create-item.dto';
import type { UpdateItemDto } from './dto/update-item.dto';
import { ivCategory } from './entities/category';
import {
  LotRuleError,
  assertTrackingRules as assertTrackingKind,
} from './domain/lots';
import { ivItem, ivItemTaxCode, ivUomConversion } from './entities/item';
import { ivStockLevel, ivStockMove } from './entities/stock';
import { ivUom } from './entities/uom';
import { nextCode } from './next-code';

export interface InventoryWarning {
  code: string;
  message: string;
}

const todayIso = () => new Date().toISOString().slice(0, 10);

/** A newly chosen unit or category must exist and be active. */
async function assertChoices(
  tx: NodePgDatabase,
  dto: { baseUomId?: string; categoryId?: string | null },
) {
  if (dto.baseUomId) {
    const [uom] = await tx
      .select({ isActive: ivUom.isActive })
      .from(ivUom)
      .where(eq(ivUom.id, dto.baseUomId));
    if (!uom?.isActive) throw new BadRequestException('Choose an active unit');
  }
  if (dto.categoryId) {
    const [category] = await tx
      .select({ isActive: ivCategory.isActive })
      .from(ivCategory)
      .where(eq(ivCategory.id, dto.categoryId));
    if (!category?.isActive)
      throw new BadRequestException('Choose an active category');
  }
}

/** Tracking can be chosen freely until the item has had stock, and then it is fixed. */
async function assertTrackingRules(
  tx: NodePgDatabase,
  current: { id: string; tracking: string; hasExpiry: boolean } | null,
  next: { tracking: string; hasExpiry: boolean; isStocked: boolean },
) {
  try {
    assertTrackingKind(next.tracking as ItemTracking, next.hasExpiry);
  } catch (e) {
    if (e instanceof LotRuleError) throw new BadRequestException(e.message);
    throw e;
  }
  if (next.tracking !== 'none' && !next.isStocked)
    throw new BadRequestException('Only stocked items can be tracked by lot');
  if (
    current &&
    (current.tracking !== next.tracking || current.hasExpiry !== next.hasExpiry)
  ) {
    const moved = await tx
      .select({ id: ivStockMove.id })
      .from(ivStockMove)
      .where(eq(ivStockMove.itemId, current.id))
      .limit(1);
    if (moved.length > 0)
      throw new ConflictException(
        'Tracking cannot change once the item has had stock',
      );
  }
}

const assertStockable = (kind: string, isStocked: boolean) => {
  if (isStocked && kind !== 'goods')
    throw new BadRequestException('Only goods can be held in stock');
};

@Injectable()
export class ItemsService extends TenantCrudService<typeof ivItem> {
  constructor(
    tenantDb: TenantDbService,
    private readonly numbering: NumberingService,
    private readonly lots: LotsService,
  ) {
    super(tenantDb, ivItem, 'Item', {
      fields: {
        sku: ivItem.sku,
        name: ivItem.name,
        alias: ivItem.alias,
        barcode: ivItem.barcode,
        kind: ivItem.kind,
        categoryId: ivItem.categoryId,
        baseUomId: ivItem.baseUomId,
        isStocked: ivItem.isStocked,
        tracking: ivItem.tracking,
        hasExpiry: ivItem.hasExpiry,
        hsnCodeId: ivItem.hsnCodeId,
        reorderLevel: ivItem.reorderLevel,
        reorderQty: ivItem.reorderQty,
        purchasePriceMinor: ivItem.purchasePriceMinor,
        salePriceMinor: ivItem.salePriceMinor,
        isActive: ivItem.isActive,
        createdAt: ivItem.createdAt,
      },
      searchFields: ['sku', 'name', 'alias', 'barcode'],
      defaultSort: { field: 'name', direction: 'asc' },
    });
  }

  private async recordConversion(
    tx: NodePgDatabase,
    tenant: TenantContext,
    itemId: string,
    conv: ItemConversionDto,
  ) {
    if (conv.fromUomId === conv.toUomId) {
      throw new BadRequestException('Conversion units must differ');
    }
    const found = await tx
      .select({ id: ivUom.id })
      .from(ivUom)
      .where(inArray(ivUom.id, [conv.fromUomId, conv.toUomId]));
    if (found.length < 2) {
      throw new BadRequestException('Choose active units for conversion');
    }
    await tx.insert(ivUomConversion).values({
      itemId,
      fromUomId: conv.fromUomId,
      toUomId: conv.toUomId,
      numerator: BigInt(conv.numerator),
      denominator: BigInt(conv.denominator),
      effectiveFrom: conv.effectiveFrom ?? todayIso(),
      changedBy: tenant.userId ?? null,
    });
  }

  /** Exact match only: a scanned code must never pick a look-alike. A barcode wins over a like SKU. */
  async byCode(tenant: TenantContext, code: string) {
    const wanted = code.trim().toLowerCase();
    if (!wanted || wanted.length > 64) return { item: null };
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(ivItem)
        .where(
          or(
            sql`lower(${ivItem.barcode}) = ${wanted}`,
            sql`lower(${ivItem.sku}) = ${wanted}`,
          ),
        )
        .limit(10),
    );
    const active = rows.filter((r) => r.isActive);
    const found =
      active.find((r) => r.barcode?.toLowerCase() === wanted) ?? active[0];
    if (found) return { item: await this.findOne(tenant, found.id) };
    // Not a product code: perhaps the serial or IMEI of one unit.
    const [unit] = await this.lots.lookup(tenant, code);
    if (!unit) return { item: null };
    const item = (await this.findOne(tenant, unit.itemId)) as {
      isActive: boolean;
    };
    return item.isActive ? { item, lot: unit } : { item: null };
  }

  override async findAll(tenant: TenantContext, query: ListQueryDto = {}) {
    const page = await super.findAll(tenant, query);
    const rows = page.rows as Array<typeof ivItem.$inferSelect>;
    const ids = rows.map((r) => r.id);
    if (ids.length === 0) return page;
    const taxRows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(ivItemTaxCode)
        .where(inArray(ivItemTaxCode.itemId, ids))
        .orderBy(desc(ivItemTaxCode.effectiveFrom), desc(ivItemTaxCode.id)),
    );
    const latestTax = new Map<string, typeof ivItemTaxCode.$inferSelect>();
    for (const tr of taxRows) {
      if (!latestTax.has(tr.itemId)) latestTax.set(tr.itemId, tr);
    }
    return {
      ...page,
      rows: rows.map((r) => {
        const t = latestTax.get(r.id);
        return {
          ...r,
          taxCodeId: t?.taxCodeId ?? null,
          priceIncludesTax: t?.priceIncludesTax ?? false,
        };
      }),
    };
  }

  override async findOne(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [item] = await db.select().from(ivItem).where(eq(ivItem.id, id));
      assertFound(item, 'Item');
      const [tax] = await db
        .select()
        .from(ivItemTaxCode)
        .where(eq(ivItemTaxCode.itemId, id))
        .orderBy(desc(ivItemTaxCode.effectiveFrom), desc(ivItemTaxCode.id))
        .limit(1);
      const [conv] = await db
        .select()
        .from(ivUomConversion)
        .where(eq(ivUomConversion.itemId, id))
        .orderBy(desc(ivUomConversion.effectiveFrom), desc(ivUomConversion.id))
        .limit(1);
      return {
        ...item,
        taxCodeId: tax?.taxCodeId ?? null,
        priceIncludesTax: tax?.priceIncludesTax ?? false,
        conversion: conv
          ? {
              fromUomId: conv.fromUomId,
              toUomId: conv.toUomId,
              numerator: Number(conv.numerator),
              denominator: Number(conv.denominator),
              effectiveFrom: conv.effectiveFrom,
            }
          : null,
      };
    });
  }

  override async createFromDto(tenant: TenantContext, dto: CreateItemDto) {
    assertStockable(dto.kind, dto.isStocked ?? false);
    const {
      taxCodeId,
      priceIncludesTax,
      effectiveFrom,
      conversion,
      ...itemDto
    } = dto;
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await assertChoices(tx, itemDto);
        await assertTrackingRules(tx, null, {
          tracking: itemDto.tracking ?? 'none',
          hasExpiry: itemDto.hasExpiry ?? false,
          isStocked: itemDto.isStocked ?? false,
        });
        const sku =
          itemDto.sku ??
          (await nextCode(tx, this.numbering, 'item', ivItem, ivItem.sku));
        const [row] = await tx
          .insert(ivItem)
          .values({ ...itemDto, sku })
          .returning();
        if (taxCodeId !== undefined || priceIncludesTax !== undefined) {
          await tx.insert(ivItemTaxCode).values({
            itemId: row.id,
            taxCodeId: taxCodeId ?? null,
            priceIncludesTax: priceIncludesTax ?? false,
            effectiveFrom: effectiveFrom ?? todayIso(),
            changedBy: tenant.userId ?? null,
          });
        }
        if (conversion) {
          await this.recordConversion(tx, tenant, row.id, conversion);
        }
        return { ...row, warnings: [] as InventoryWarning[] };
      }),
    );
  }

  override async updateFromDto(
    tenant: TenantContext,
    id: string,
    dto: UpdateItemDto,
  ) {
    const {
      taxCodeId,
      priceIncludesTax,
      effectiveFrom,
      conversion,
      ...itemDto
    } = dto;
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [current] = await tx
          .select()
          .from(ivItem)
          .where(eq(ivItem.id, id))
          .for('update');
        assertFound(current, 'Item');
        assertStockable(
          itemDto.kind ?? current.kind,
          itemDto.isStocked ?? current.isStocked,
        );
        await assertTrackingRules(tx, current, {
          tracking: itemDto.tracking ?? current.tracking,
          hasExpiry: itemDto.hasExpiry ?? current.hasExpiry,
          isStocked: itemDto.isStocked ?? current.isStocked,
        });
        // Keeping an already chosen unit or category that was since deactivated stays allowed.
        await assertChoices(tx, {
          baseUomId:
            itemDto.baseUomId === current.baseUomId
              ? undefined
              : itemDto.baseUomId,
          categoryId:
            itemDto.categoryId === current.categoryId
              ? null
              : itemDto.categoryId,
        });
        const [row] = await tx
          .update(ivItem)
          .set({ ...itemDto, updatedAt: new Date() })
          .where(eq(ivItem.id, id))
          .returning();

        const warnings: InventoryWarning[] = [];
        if (taxCodeId !== undefined || priceIncludesTax !== undefined) {
          const [latestTax] = await tx
            .select()
            .from(ivItemTaxCode)
            .where(eq(ivItemTaxCode.itemId, id))
            .orderBy(desc(ivItemTaxCode.effectiveFrom), desc(ivItemTaxCode.id))
            .limit(1);
          const nextTaxId =
            taxCodeId !== undefined
              ? taxCodeId
              : (latestTax?.taxCodeId ?? null);
          const nextInclusive =
            priceIncludesTax !== undefined
              ? priceIncludesTax
              : (latestTax?.priceIncludesTax ?? false);
          const changed =
            !latestTax ||
            (latestTax.taxCodeId ?? null) !== (nextTaxId ?? null) ||
            latestTax.priceIncludesTax !== nextInclusive;
          if (changed) {
            await tx.insert(ivItemTaxCode).values({
              itemId: id,
              taxCodeId: nextTaxId ?? null,
              priceIncludesTax: nextInclusive,
              effectiveFrom: effectiveFrom ?? todayIso(),
              changedBy: tenant.userId ?? null,
            });
            warnings.push({
              code: 'ITEM_TAX_CHANGED',
              message:
                'Posted documents keep their snapshot; this GST / tax code applies to future documents.',
            });
          }
        }
        if (conversion) {
          await this.recordConversion(tx, tenant, id, conversion);
          warnings.push({
            code: 'ITEM_CONVERSION_CHANGED',
            message:
              'Posted documents keep their snapshot; this unit conversion applies to future documents.',
          });
        }
        if (itemDto.isActive === false && current.isActive) {
          const [stock] = await tx
            .select({
              qty: sql<string>`coalesce(sum(${ivStockLevel.qtyOnHand}), 0)`,
            })
            .from(ivStockLevel)
            .where(eq(ivStockLevel.itemId, id));
          if (BigInt(stock?.qty ?? '0') > 0n) {
            warnings.push({
              code: 'ITEM_DEACTIVATED_WITH_STOCK',
              message:
                'Item still has stock on hand. New documents against it are refused; reversals are allowed.',
            });
          }
        }
        return { ...row, warnings };
      }),
    );
  }

  /** I-11: allow delete only while no stock move or tax line references the item. */
  override async remove(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [current] = await tx
          .select({ id: ivItem.id })
          .from(ivItem)
          .where(eq(ivItem.id, id))
          .for('update');
        assertFound(current, 'Item');
        const [moved] = await tx
          .select({ id: ivStockMove.id })
          .from(ivStockMove)
          .where(eq(ivStockMove.itemId, id))
          .limit(1);
        const [taxed] = await tx
          .select({ id: ivItemTaxCode.id })
          .from(ivItemTaxCode)
          .where(eq(ivItemTaxCode.itemId, id))
          .limit(1);
        if (moved || taxed) {
          throw new ConflictException(
            'Item is referenced by stock moves or tax lines; deactivate instead',
          );
        }
        await tx.delete(ivUomConversion).where(eq(ivUomConversion.itemId, id));
        await tx.delete(ivItem).where(eq(ivItem.id, id));
        return { ok: true };
      }),
    );
  }

  /** I-9: read-only timeline of dated tax-code or unit-conversion changes. */
  async history(
    tenant: TenantContext,
    q: {
      type?: 'tax' | 'conversion';
      itemId?: string;
      limit?: number;
      offset?: number;
    },
  ) {
    const kind = q.type === 'conversion' ? 'conversion' : 'tax';
    const limit = Math.min(Math.max(q.limit ?? 25, 1), 100);
    const offset = Math.max(q.offset ?? 0, 0);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      if (kind === 'tax') {
        const where = q.itemId ? eq(ivItemTaxCode.itemId, q.itemId) : undefined;
        const [{ total }] = await db
          .select({ total: count() })
          .from(ivItemTaxCode)
          .innerJoin(ivItem, eq(ivItem.id, ivItemTaxCode.itemId))
          .where(where);
        const rows = await db
          .select({
            id: ivItemTaxCode.id,
            itemId: ivItemTaxCode.itemId,
            sku: ivItem.sku,
            itemName: ivItem.name,
            taxCodeId: ivItemTaxCode.taxCodeId,
            previousTaxCodeId: sql<
              string | null
            >`lag(${ivItemTaxCode.taxCodeId}) OVER (PARTITION BY ${ivItemTaxCode.itemId} ORDER BY ${ivItemTaxCode.effectiveFrom} ASC, ${ivItemTaxCode.id} ASC)`,
            priceIncludesTax: ivItemTaxCode.priceIncludesTax,
            effectiveFrom: ivItemTaxCode.effectiveFrom,
            changedBy: ivItemTaxCode.changedBy,
            createdAt: ivItemTaxCode.createdAt,
          })
          .from(ivItemTaxCode)
          .innerJoin(ivItem, eq(ivItem.id, ivItemTaxCode.itemId))
          .where(where)
          .orderBy(desc(ivItemTaxCode.effectiveFrom), desc(ivItemTaxCode.id))
          .limit(limit)
          .offset(offset);
        return { type: kind, rows, total };
      }

      const where = q.itemId ? eq(ivUomConversion.itemId, q.itemId) : undefined;
      const [{ total }] = await db
        .select({ total: count() })
        .from(ivUomConversion)
        .innerJoin(ivItem, eq(ivItem.id, ivUomConversion.itemId))
        .where(where);
      const rows = await db
        .select({
          id: ivUomConversion.id,
          itemId: ivUomConversion.itemId,
          sku: ivItem.sku,
          itemName: ivItem.name,
          fromUomId: ivUomConversion.fromUomId,
          toUomId: ivUomConversion.toUomId,
          numerator: ivUomConversion.numerator,
          denominator: ivUomConversion.denominator,
          effectiveFrom: ivUomConversion.effectiveFrom,
          changedBy: ivUomConversion.changedBy,
          createdAt: ivUomConversion.createdAt,
        })
        .from(ivUomConversion)
        .innerJoin(ivItem, eq(ivItem.id, ivUomConversion.itemId))
        .where(where)
        .orderBy(desc(ivUomConversion.effectiveFrom), desc(ivUomConversion.id))
        .limit(limit)
        .offset(offset);
      return {
        type: kind,
        rows: rows.map((r) => ({
          ...r,
          numerator: Number(r.numerator),
          denominator: Number(r.denominator),
        })),
        total,
      };
    });
  }

  /** INV-7: resolve the item's effective tax code on `asOfDate`. */
  async effectiveTaxCode(
    tx: NodePgDatabase,
    itemId: string,
    asOfDate: string,
  ): Promise<{ taxCodeId: string | null; priceIncludesTax: boolean } | null> {
    const [row] = await tx
      .select({
        taxCodeId: ivItemTaxCode.taxCodeId,
        priceIncludesTax: ivItemTaxCode.priceIncludesTax,
      })
      .from(ivItemTaxCode)
      .where(
        and(
          eq(ivItemTaxCode.itemId, itemId),
          lte(ivItemTaxCode.effectiveFrom, asOfDate),
        ),
      )
      .orderBy(desc(ivItemTaxCode.effectiveFrom), desc(ivItemTaxCode.id))
      .limit(1);
    return row ?? null;
  }
}
