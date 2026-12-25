import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { NumberingService } from '../../core/numbering';
import { BranchAccessService, BranchesService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AccountingSettingsService, PartiesService } from '../accounting';
import { EmployeesService } from '../employees';
import { AssetsSettingsService } from './assets-settings.service';
import { AssetRuleError, validateAsset } from './domain/depreciation';
import type { CapitaliseDto } from './dto/assets-actions.dto';
import type { CreateAssetDto } from './dto/create-asset.dto';
import type { UpdateAssetDto } from './dto/update-asset.dto';
import { assetsAsset } from './entities/asset';
import { assetsCategory } from './entities/category';
import { assetsCustodyHistory } from './entities/custody-history';
import { assetsSubCategory } from './entities/sub-category';
import { assetsZone } from './entities/zone';

const listConfig: ListQueryConfig = {
  fields: {
    assetNo: assetsAsset.assetNo,
    name: assetsAsset.name,
    assetType: assetsAsset.assetType,
    status: assetsAsset.status,
    condition: assetsAsset.condition,
    ownershipType: assetsAsset.ownershipType,
    categoryId: assetsAsset.categoryId,
    subCategoryId: assetsAsset.subCategoryId,
    branchId: assetsAsset.branchId,
    zoneId: assetsAsset.zoneId,
    custodianEmployeeId: assetsAsset.custodianEmployeeId,
    vendorPartyId: assetsAsset.vendorPartyId,
    serialNumber: assetsAsset.serialNumber,
    brand: assetsAsset.brand,
    model: assetsAsset.model,
    purchaseDate: assetsAsset.purchaseDate,
    warrantyExpiryDate: assetsAsset.warrantyExpiryDate,
    createdAt: assetsAsset.createdAt,
  },
  searchFields: ['assetNo', 'name', 'serialNumber', 'brand', 'model'],
  defaultSort: { field: 'assetNo', direction: 'asc' },
};

type Row = typeof assetsAsset.$inferSelect;

/** Money leaves the API as strings; book value is cost less what has been depreciated. */
export const toApi = (r: Row) => ({
  ...r,
  purchasePriceMinor: r.purchasePriceMinor.toString(),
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
    private readonly assetsSettings: AssetsSettingsService,
    private readonly numbering: NumberingService,
    private readonly parties: PartiesService,
    private readonly employees: EmployeesService,
  ) {}

  async findAll(tenant: TenantContext, query: ListQueryDto) {
    const scope = await this.access.scope(tenant);
    const extra = [isNull(assetsAsset.deletedAt)];
    if (scope !== null) {
      extra.push(
        sql`${assetsAsset.branchId} IN (${sql.join(
          scope.map((b) => sql`${b}`),
          sql`, `,
        )})`,
      );
    }
    const page = await this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(db, assetsAsset, query, listConfig, extra),
    );
    return { ...page, rows: page.rows.map(toApi) };
  }

  /** What one person has in their keeping. No branch scope: it is their own list. */
  async heldBy(tenant: TenantContext, employeeId: string) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ id: assetsAsset.id, name: assetsAsset.name })
        .from(assetsAsset)
        .where(
          and(
            eq(assetsAsset.custodianEmployeeId, employeeId),
            isNull(assetsAsset.deletedAt),
          ),
        ),
    );
    return rows;
  }

  async findOne(tenant: TenantContext, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(assetsAsset)
        .where(and(eq(assetsAsset.id, id), isNull(assetsAsset.deletedAt))),
    );
    return toApi(assertFound(row, 'Asset'));
  }

  custodyHistory(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(assetsCustodyHistory)
        .where(eq(assetsCustodyHistory.assetId, id))
        .orderBy(desc(assetsCustodyHistory.createdAt)),
    );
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

  private assertGeoPair(lat?: string | null, lng?: string | null) {
    const hasLat = lat !== undefined && lat !== null && lat !== '';
    const hasLng = lng !== undefined && lng !== null && lng !== '';
    if (hasLat !== hasLng) {
      throw new BadRequestException(
        'Latitude and longitude must both be provided together',
      );
    }
  }

  private async assertExternalRefs(
    tenant: TenantContext,
    vendorPartyId?: string | null,
    custodianEmployeeId?: string | null,
  ) {
    if (vendorPartyId) {
      await this.parties.findOne(tenant, vendorPartyId);
    }
    if (custodianEmployeeId) {
      const names = await this.employees.namesOf(tenant, [custodianEmployeeId]);
      if (!names.has(custodianEmployeeId)) {
        throw new BadRequestException('Assigned custodian employee not found');
      }
    }
  }

  /** Salvage defaults to the category's share of the cost, rounded down to a minor unit. */
  private values(
    dto: Pick<
      CreateAssetDto,
      | 'costMinor'
      | 'purchasePriceMinor'
      | 'salvageMinor'
      | 'depreciatedMinor'
      | 'method'
      | 'lifeMonths'
      | 'rateBp'
    >,
    cat: typeof assetsCategory.$inferSelect,
  ) {
    const cost = BigInt(dto.costMinor);
    const purchasePrice =
      dto.purchasePriceMinor !== undefined
        ? BigInt(dto.purchasePriceMinor)
        : cost;
    if (purchasePrice < 0n) {
      throw new BadRequestException('Purchase price cannot be negative');
    }
    const salvage =
      dto.salvageMinor !== undefined
        ? BigInt(dto.salvageMinor)
        : (cost * BigInt(cat.salvageBp)) / 10_000n;
    const depreciated =
      dto.depreciatedMinor !== undefined ? BigInt(dto.depreciatedMinor) : 0n;
    const method = (dto.method ?? cat.method) as 'slm' | 'wdv';
    const lifeMonths =
      dto.lifeMonths !== undefined
        ? dto.lifeMonths
        : method === 'slm'
          ? cat.usefulLifeMonths
          : null;
    const rateBp =
      dto.rateBp !== undefined
        ? dto.rateBp
        : method === 'wdv'
          ? cat.rateBp
          : null;
    try {
      validateAsset({
        method,
        costMinor: cost,
        salvageMinor: salvage,
        lifeMonths,
        rateBp,
      });
    } catch (e) {
      if (e instanceof AssetRuleError) throw new BadRequestException(e.message);
      throw e;
    }
    if (depreciated < 0n || depreciated > cost - salvage) {
      throw new BadRequestException(
        'Accumulated depreciation must be between 0 and (cost − salvage)',
      );
    }
    return {
      cost,
      purchasePrice,
      salvage,
      depreciated,
      method,
      lifeMonths,
      rateBp,
    };
  }

  async create(tenant: TenantContext, dto: CreateAssetDto) {
    this.assertGeoPair(dto.latitude, dto.longitude);
    const [currency, cat] = await Promise.all([
      this.baseCurrency(tenant),
      this.categoryOf(tenant, dto.categoryId),
      this.assertExternalRefs(
        tenant,
        dto.vendorPartyId,
        dto.custodianEmployeeId,
      ),
    ]);
    await this.access.assertCanPost(tenant, dto.branchId);
    const {
      cost,
      purchasePrice,
      salvage,
      depreciated,
      method,
      lifeMonths,
      rateBp,
    } = this.values(dto, cat);

    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        if (dto.branchId) await this.branches.assertUsable(tx, [dto.branchId]);
        if (dto.subCategoryId) {
          const [sub] = await tx
            .select({
              id: assetsSubCategory.id,
              categoryId: assetsSubCategory.categoryId,
              isActive: assetsSubCategory.isActive,
            })
            .from(assetsSubCategory)
            .where(
              and(
                eq(assetsSubCategory.id, dto.subCategoryId),
                isNull(assetsSubCategory.deletedAt),
              ),
            );
          const foundSub = assertFound(sub, 'Sub-category');
          if (foundSub.categoryId !== cat.id) {
            throw new BadRequestException(
              'Sub-category does not belong to the selected category',
            );
          }
          if (!foundSub.isActive) {
            throw new BadRequestException('Sub-category is inactive');
          }
        }
        if (dto.zoneId) {
          const [zone] = await tx
            .select({
              id: assetsZone.id,
              branchId: assetsZone.branchId,
              isActive: assetsZone.isActive,
            })
            .from(assetsZone)
            .where(
              and(eq(assetsZone.id, dto.zoneId), isNull(assetsZone.deletedAt)),
            );
          const foundZone = assertFound(zone, 'Zone');
          if (dto.branchId && foundZone.branchId !== dto.branchId) {
            throw new BadRequestException(
              'Zone does not belong to the selected location',
            );
          }
          if (!foundZone.isActive) {
            throw new BadRequestException('Zone is inactive');
          }
        }

        const cfg = await this.assetsSettings.read(tx);
        let assetNo = dto.assetNo?.trim();
        if (!assetNo) {
          if (!cfg.autoGenerateId) {
            throw new BadRequestException(
              'Asset ID is required when auto-generation is disabled',
            );
          }
          const issued = await this.numbering.next(tx, 'assets.asset', '', {
            prefix: cfg.idPrefix,
            padding: cfg.idPadding,
          });
          assetNo = issued.formatted;
        }

        const inserted = await tx
          .insert(assetsAsset)
          .values({
            assetNo,
            name: dto.name.trim(),
            assetType: dto.assetType ?? 'tangible_fixed',
            categoryId: cat.id,
            subCategoryId: dto.subCategoryId ?? null,
            branchId: dto.branchId ?? null,
            zoneId: dto.zoneId ?? null,
            uomCode: dto.uomCode?.trim() || 'nos',
            condition: dto.condition ?? 'excellent',
            ownershipType: dto.ownershipType ?? 'owned',
            brand: dto.brand?.trim() || null,
            model: dto.model?.trim() || null,
            serialNumber: dto.serialNumber?.trim() || null,
            warrantyExpiryDate: dto.warrantyExpiryDate ?? null,
            custodianEmployeeId: dto.custodianEmployeeId ?? null,
            latitude: dto.latitude ?? null,
            longitude: dto.longitude ?? null,
            description: dto.description?.trim() || null,
            purchaseDate: dto.purchaseDate,
            purchasePriceMinor: purchasePrice,
            startDate: dto.startDate ?? null,
            costMinor: cost,
            salvageMinor: salvage,
            vendorPartyId: dto.vendorPartyId ?? null,
            purchaseOrderNo: dto.purchaseOrderNo?.trim() || null,
            invoiceNo: dto.invoiceNo?.trim() || null,
            invoiceDate: dto.invoiceDate ?? null,
            currency,
            method,
            lifeMonths,
            rateBp,
            depreciatedMinor: depreciated,
          })
          .returning();

        if (dto.custodianEmployeeId || dto.zoneId) {
          await tx.insert(assetsCustodyHistory).values({
            assetId: inserted[0].id,
            fromEmployeeId: null,
            toEmployeeId: dto.custodianEmployeeId ?? null,
            fromZoneId: null,
            toZoneId: dto.zoneId ?? null,
            changedBy: tenant.userId,
            note: 'Initial assignment',
          });
        }
        return inserted;
      }),
    );
    return toApi(row);
  }

  async update(tenant: TenantContext, id: string, dto: UpdateAssetDto) {
    const current = await this.findOne(tenant, id);
    if (current.status !== 'draft')
      throw new ConflictException('Only a draft asset can be edited');
    const nextLat =
      dto.latitude !== undefined ? dto.latitude : current.latitude;
    const nextLng =
      dto.longitude !== undefined ? dto.longitude : current.longitude;
    this.assertGeoPair(nextLat, nextLng);

    const catId = dto.categoryId ?? current.categoryId;
    const cat = await this.categoryOf(tenant, catId);
    await this.assertExternalRefs(
      tenant,
      dto.vendorPartyId,
      dto.custodianEmployeeId,
    );

    const {
      cost,
      purchasePrice,
      salvage,
      depreciated,
      method,
      lifeMonths,
      rateBp,
    } = this.values(
      {
        costMinor: dto.costMinor ?? current.costMinor,
        purchasePriceMinor:
          dto.purchasePriceMinor ?? current.purchasePriceMinor,
        salvageMinor:
          dto.salvageMinor ??
          (dto.categoryId || dto.costMinor ? undefined : current.salvageMinor),
        depreciatedMinor: dto.depreciatedMinor ?? current.depreciatedMinor,
        method: dto.method ?? (current.method as 'slm' | 'wdv'),
        lifeMonths:
          dto.lifeMonths !== undefined
            ? dto.lifeMonths
            : (current.lifeMonths ?? undefined),
        rateBp:
          dto.rateBp !== undefined ? dto.rateBp : (current.rateBp ?? undefined),
      },
      cat,
    );
    const nextBranchId = dto.branchId ?? current.branchId;
    await this.access.assertCanPost(tenant, nextBranchId);

    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        if (dto.branchId) await this.branches.assertUsable(tx, [dto.branchId]);
        if (dto.subCategoryId) {
          const [sub] = await tx
            .select({
              id: assetsSubCategory.id,
              categoryId: assetsSubCategory.categoryId,
            })
            .from(assetsSubCategory)
            .where(
              and(
                eq(assetsSubCategory.id, dto.subCategoryId),
                isNull(assetsSubCategory.deletedAt),
              ),
            );
          const foundSub = assertFound(sub, 'Sub-category');
          if (foundSub.categoryId !== cat.id) {
            throw new BadRequestException(
              'Sub-category does not belong to the selected category',
            );
          }
        }
        if (dto.zoneId) {
          const [zone] = await tx
            .select({ id: assetsZone.id, branchId: assetsZone.branchId })
            .from(assetsZone)
            .where(
              and(eq(assetsZone.id, dto.zoneId), isNull(assetsZone.deletedAt)),
            );
          const foundZone = assertFound(zone, 'Zone');
          if (nextBranchId && foundZone.branchId !== nextBranchId) {
            throw new BadRequestException(
              'Zone does not belong to the selected location',
            );
          }
        }

        const nextCustodian =
          dto.custodianEmployeeId !== undefined
            ? dto.custodianEmployeeId
            : current.custodianEmployeeId;
        const nextZone = dto.zoneId !== undefined ? dto.zoneId : current.zoneId;

        const updated = await tx
          .update(assetsAsset)
          .set({
            ...(dto.name ? { name: dto.name.trim() } : {}),
            ...(dto.assetType ? { assetType: dto.assetType } : {}),
            ...(dto.branchId !== undefined ? { branchId: dto.branchId } : {}),
            ...(dto.subCategoryId !== undefined
              ? { subCategoryId: dto.subCategoryId }
              : {}),
            ...(dto.zoneId !== undefined ? { zoneId: dto.zoneId } : {}),
            ...(dto.uomCode ? { uomCode: dto.uomCode.trim() } : {}),
            ...(dto.condition ? { condition: dto.condition } : {}),
            ...(dto.ownershipType ? { ownershipType: dto.ownershipType } : {}),
            ...(dto.brand !== undefined
              ? { brand: dto.brand?.trim() || null }
              : {}),
            ...(dto.model !== undefined
              ? { model: dto.model?.trim() || null }
              : {}),
            ...(dto.serialNumber !== undefined
              ? { serialNumber: dto.serialNumber?.trim() || null }
              : {}),
            ...(dto.warrantyExpiryDate !== undefined
              ? { warrantyExpiryDate: dto.warrantyExpiryDate }
              : {}),
            ...(dto.custodianEmployeeId !== undefined
              ? { custodianEmployeeId: dto.custodianEmployeeId }
              : {}),
            ...(dto.latitude !== undefined ? { latitude: dto.latitude } : {}),
            ...(dto.longitude !== undefined
              ? { longitude: dto.longitude }
              : {}),
            ...(dto.description !== undefined
              ? { description: dto.description?.trim() || null }
              : {}),
            ...(dto.purchaseDate ? { purchaseDate: dto.purchaseDate } : {}),
            ...(dto.startDate !== undefined
              ? { startDate: dto.startDate }
              : {}),
            ...(dto.vendorPartyId !== undefined
              ? { vendorPartyId: dto.vendorPartyId }
              : {}),
            ...(dto.purchaseOrderNo !== undefined
              ? { purchaseOrderNo: dto.purchaseOrderNo?.trim() || null }
              : {}),
            ...(dto.invoiceNo !== undefined
              ? { invoiceNo: dto.invoiceNo?.trim() || null }
              : {}),
            ...(dto.invoiceDate !== undefined
              ? { invoiceDate: dto.invoiceDate }
              : {}),
            categoryId: cat.id,
            purchasePriceMinor: purchasePrice,
            costMinor: cost,
            salvageMinor: salvage,
            depreciatedMinor: depreciated,
            method,
            lifeMonths,
            rateBp,
            updatedAt: new Date(),
          })
          .where(eq(assetsAsset.id, id))
          .returning();

        if (
          nextCustodian !== current.custodianEmployeeId ||
          nextZone !== current.zoneId
        ) {
          await tx.insert(assetsCustodyHistory).values({
            assetId: id,
            fromEmployeeId: current.custodianEmployeeId ?? null,
            toEmployeeId: nextCustodian ?? null,
            fromZoneId: current.zoneId ?? null,
            toZoneId: nextZone ?? null,
            changedBy: tenant.userId,
            note: dto.custodyNote?.trim() || null,
          });
        }
        return updated;
      }),
    );
    return toApi(row);
  }

  async remove(tenant: TenantContext, id: string) {
    const current = await this.findOne(tenant, id);
    if (current.status !== 'draft')
      throw new ConflictException('Only a draft asset can be deleted');
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(assetsAsset)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(eq(assetsAsset.id, id)),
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
