import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService, BranchesService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AccountingSettingsService } from '../accounting';
import { AssetRuleError, validateAsset } from './domain/depreciation';
import type { CreateAssetDto } from './dto/create-asset.dto';
import type { CapitaliseDto } from './dto/assets-actions.dto';
import type { UpdateAssetDto } from './dto/update-asset.dto';
import { assetsAsset } from './entities/asset';
import { assetsCategory } from './entities/category';

const listConfig: ListQueryConfig = {
  fields: {
    assetNo: assetsAsset.assetNo,
    name: assetsAsset.name,
    status: assetsAsset.status,
    categoryId: assetsAsset.categoryId,
    branchId: assetsAsset.branchId,
    purchaseDate: assetsAsset.purchaseDate,
    createdAt: assetsAsset.createdAt,
  },
  searchFields: ['assetNo', 'name'],
  defaultSort: { field: 'assetNo', direction: 'asc' },
};

type Row = typeof assetsAsset.$inferSelect;

/** Money leaves the API as strings; book value is cost less what has been depreciated. */
export const toApi = (r: Row) => ({
  ...r,
  costMinor: r.costMinor.toString(),
  salvageMinor: r.salvageMinor.toString(),
  depreciatedMinor: r.depreciatedMinor.toString(),
  bookValueMinor: (r.costMinor - r.depreciatedMinor).toString(),
});

@Injectable()
export class AssetsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
    private readonly branches: BranchesService,
    private readonly accountingSettings: AccountingSettingsService,
  ) {}

  async findAll(tenant: TenantContext, query: ListQueryDto) {
    const scope = await this.access.scope(tenant);
    const page = await this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(
        db,
        assetsAsset,
        query,
        listConfig,
        scope === null
          ? []
          : [
              sql`${assetsAsset.branchId} IN (${sql.join(
                scope.map((b) => sql`${b}`),
                sql`, `,
              )})`,
            ],
      ),
    );
    return { ...page, rows: page.rows.map(toApi) };
  }

  async findOne(tenant: TenantContext, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(assetsAsset).where(eq(assetsAsset.id, id)),
    );
    return toApi(assertFound(row, 'Asset'));
  }

  /** The base currency is the asset currency; an asset cannot be registered before it is set. */
  private async baseCurrency(tenant: TenantContext): Promise<string> {
    const { baseCurrency } = await this.accountingSettings.get(tenant);
    if (!baseCurrency)
      throw new ConflictException(
        'Set the base currency in the accounting settings first',
      );
    return baseCurrency;
  }

  private async categoryOf(tenant: TenantContext, id: string) {
    const [cat] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(assetsCategory).where(eq(assetsCategory.id, id)),
    );
    const found = assertFound(cat, 'Category');
    if (!found.isActive) throw new BadRequestException('Category is inactive');
    return found;
  }

  /** Salvage defaults to the category's share of the cost, rounded down to a minor unit. */
  private values(
    dto: Pick<CreateAssetDto, 'costMinor' | 'salvageMinor'>,
    cat: typeof assetsCategory.$inferSelect,
  ) {
    const cost = BigInt(dto.costMinor);
    const salvage =
      dto.salvageMinor !== undefined
        ? BigInt(dto.salvageMinor)
        : (cost * BigInt(cat.salvageBp)) / 10_000n;
    try {
      validateAsset({
        method: cat.method as 'slm' | 'wdv',
        costMinor: cost,
        salvageMinor: salvage,
        lifeMonths: cat.usefulLifeMonths,
        rateBp: cat.rateBp,
      });
    } catch (e) {
      if (e instanceof AssetRuleError) throw new BadRequestException(e.message);
      throw e;
    }
    return { cost, salvage };
  }

  async create(tenant: TenantContext, dto: CreateAssetDto) {
    const [currency, cat] = await Promise.all([
      this.baseCurrency(tenant),
      this.categoryOf(tenant, dto.categoryId),
    ]);
    await this.access.assertCanPost(tenant, dto.branchId);
    const { cost, salvage } = this.values(dto, cat);
    const [row] = await this.tenantDb.withTenantDb(tenant, async (db) => {
      if (dto.branchId) await this.branches.assertUsable(db, [dto.branchId]);
      return db
        .insert(assetsAsset)
        .values({
          assetNo: dto.assetNo.trim(),
          name: dto.name.trim(),
          categoryId: cat.id,
          branchId: dto.branchId ?? null,
          purchaseDate: dto.purchaseDate,
          costMinor: cost,
          salvageMinor: salvage,
          currency,
          method: cat.method,
          lifeMonths: cat.usefulLifeMonths,
          rateBp: cat.rateBp,
        })
        .returning();
    });
    return toApi(row);
  }

  async update(tenant: TenantContext, id: string, dto: UpdateAssetDto) {
    const current = await this.findOne(tenant, id);
    if (current.status !== 'draft')
      throw new ConflictException('Only a draft asset can be edited');
    const catId = dto.categoryId ?? current.categoryId;
    const cat = await this.categoryOf(tenant, catId);
    const { cost, salvage } = this.values(
      {
        costMinor: dto.costMinor ?? current.costMinor,
        salvageMinor:
          dto.salvageMinor ??
          (dto.categoryId || dto.costMinor ? undefined : current.salvageMinor),
      },
      cat,
    );
    await this.access.assertCanPost(tenant, dto.branchId ?? current.branchId);
    const [row] = await this.tenantDb.withTenantDb(tenant, async (db) => {
      if (dto.branchId) await this.branches.assertUsable(db, [dto.branchId]);
      return db
        .update(assetsAsset)
        .set({
          ...(dto.name ? { name: dto.name.trim() } : {}),
          ...(dto.branchId ? { branchId: dto.branchId } : {}),
          ...(dto.purchaseDate ? { purchaseDate: dto.purchaseDate } : {}),
          categoryId: cat.id,
          costMinor: cost,
          salvageMinor: salvage,
          method: cat.method,
          lifeMonths: cat.usefulLifeMonths,
          rateBp: cat.rateBp,
          updatedAt: new Date(),
        })
        .where(eq(assetsAsset.id, id))
        .returning();
    });
    return toApi(row);
  }

  async remove(tenant: TenantContext, id: string) {
    const current = await this.findOne(tenant, id);
    if (current.status !== 'draft')
      throw new ConflictException('Only a draft asset can be deleted');
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.delete(assetsAsset).where(eq(assetsAsset.id, id)),
    );
    return { ok: true };
  }

  /** Puts a draft into service: from the start date it is depreciated. Its cost is already in the books. */
  async capitalise(tenant: TenantContext, id: string, dto: CapitaliseDto) {
    const current = await this.findOne(tenant, id);
    if (current.status !== 'draft')
      throw new ConflictException('This asset is already in service');
    if (dto.startDate < current.purchaseDate)
      throw new BadRequestException(
        'Depreciation cannot start before the purchase date',
      );
    await this.access.assertCanPost(tenant, current.branchId);
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(assetsAsset)
        .set({
          status: 'active',
          startDate: dto.startDate,
          updatedAt: new Date(),
        })
        .where(eq(assetsAsset.id, id))
        .returning(),
    );
    return toApi(row);
  }
}
