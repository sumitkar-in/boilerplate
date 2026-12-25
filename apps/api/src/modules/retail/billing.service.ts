import { BadRequestException, Injectable } from '@nestjs/common';
import { asc, desc, eq } from 'drizzle-orm';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { assertVisible, inBranches } from './branch';
import type { CouponDto, DraftDto, SeriesDto } from './dto/billing.dto';
import {
  retailBillDraft,
  retailCoupon,
  retailSeries,
} from './entities/billing';
import { RetailSettingsService } from './settings.service';

const DRAFTS: ListQueryConfig = {
  fields: {
    label: retailBillDraft.label,
    createdAt: retailBillDraft.createdAt,
  },
  searchFields: ['label'],
  defaultSort: { field: 'createdAt', direction: 'desc' },
};

const couponToApi = (c: typeof retailCoupon.$inferSelect) => ({
  ...c,
  valueMinor: c.valueMinor.toString(),
  minBillMinor: c.minBillMinor.toString(),
});

/** Numbering series, coupons and held bills: what the counter picks from. None of it posts anything. */
@Injectable()
export class BillingService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly settings: RetailSettingsService,
    private readonly access: BranchAccessService,
  ) {}

  listSeries(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(retailSeries).orderBy(asc(retailSeries.name)),
    );
  }

  createSeries(tenant: TenantContext, dto: SeriesDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const cfg = await this.settings.read(db);
      if (dto.prefix.toLowerCase() === cfg.billPrefix.toLowerCase())
        throw new BadRequestException('That prefix is the default bill prefix');
      const [row] = await db.insert(retailSeries).values(dto).returning();
      return row;
    });
  }

  setSeriesActive(tenant: TenantContext, id: string, isActive: boolean) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .update(retailSeries)
        .set({ isActive })
        .where(eq(retailSeries.id, id))
        .returning();
      assertFound(row, 'Series');
      return row;
    });
  }

  listCoupons(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, async (db) =>
      (
        await db
          .select()
          .from(retailCoupon)
          .orderBy(desc(retailCoupon.createdAt))
      ).map(couponToApi),
    );
  }

  createCoupon(tenant: TenantContext, dto: CouponDto) {
    const valueMinor = BigInt(dto.valueMinor ?? '0');
    if (dto.kind === 'percent' ? !dto.valueBp : valueMinor === 0n)
      throw new BadRequestException('Enter what the coupon takes off');
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .insert(retailCoupon)
        .values({
          ...dto,
          valueBp: dto.kind === 'percent' ? dto.valueBp : 0,
          valueMinor: dto.kind === 'amount' ? valueMinor : 0n,
          minBillMinor: BigInt(dto.minBillMinor ?? '0'),
        })
        .returning();
      return couponToApi(row);
    });
  }

  setCouponActive(tenant: TenantContext, id: string, isActive: boolean) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .update(retailCoupon)
        .set({ isActive })
        .where(eq(retailCoupon.id, id))
        .returning();
      assertFound(row, 'Coupon');
      return couponToApi(row);
    });
  }

  async listDrafts(tenant: TenantContext, q: ListQueryDto) {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(
        db,
        retailBillDraft,
        q,
        DRAFTS,
        inBranches(retailBillDraft.branchId, scope),
      ),
    );
  }

  async saveDraft(tenant: TenantContext, dto: DraftDto, id?: string) {
    await this.access.assertCanPost(tenant, dto.bill.branchId);
    const values = {
      label: dto.label,
      branchId: dto.bill.branchId ?? null,
      partyId: dto.bill.partyId ?? null,
      replacesBillId: dto.replacesBillId ?? null,
      payload: { ...dto.bill } as Record<string, unknown>,
    };
    if (id) await this.draft(tenant, id);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = id
        ? await db
            .update(retailBillDraft)
            .set({ ...values, updatedAt: new Date() })
            .where(eq(retailBillDraft.id, id))
            .returning()
        : await db
            .insert(retailBillDraft)
            .values({ ...values, createdBy: tenant.userId })
            .returning();
      assertFound(row, 'Held bill');
      return row;
    });
  }

  async draft(tenant: TenantContext, id: string) {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .select()
        .from(retailBillDraft)
        .where(eq(retailBillDraft.id, id));
      assertFound(row, 'Held bill');
      assertVisible(scope, row.branchId, 'Held bill');
      return row;
    });
  }

  async removeDraft(tenant: TenantContext, id: string) {
    await this.draft(tenant, id);
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.delete(retailBillDraft).where(eq(retailBillDraft.id, id)),
    );
  }
}
