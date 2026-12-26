import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { ACCOUNTING_FEATURE_KEY } from '@boilerplate/contracts';
import { and, desc, eq, isNull } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AccountingSettingsService, PostingService } from '../accounting';
import { EmployeesService } from '../employees';
import { addMonths } from './domain/depreciation';
import type {
  ImpairmentDto,
  MaintenanceDto,
  TransferAssetDto,
} from './dto/asset-events.dto';
import { assetsAsset, assetsEvent } from './entities/asset';
import { assetsCategory } from './entities/category';
import { assetsCustodyHistory } from './entities/custody-history';
import { assetsZone } from './entities/zone';

type Asset = typeof assetsAsset.$inferSelect;

/** Transfers, maintenance and impairment of assets in service, each a dated record. */
@Injectable()
export class AssetEventsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly posting: PostingService,
    private readonly accounting: AccountingSettingsService,
    private readonly access: BranchAccessService,
    private readonly employees: EmployeesService,
  ) {}

  async list(tenant: TenantContext, assetId: string) {
    const rows = await this.change(tenant, assetId, (tx) =>
      tx
        .select()
        .from(assetsEvent)
        .where(eq(assetsEvent.assetId, assetId))
        .orderBy(desc(assetsEvent.eventDate), desc(assetsEvent.createdAt)),
    );
    return rows.map((r) => ({
      ...r,
      amountMinor: r.amountMinor?.toString() ?? null,
    }));
  }

  /** A new place or holder within the same branch; nothing is posted. */
  async transfer(tenant: TenantContext, id: string, dto: TransferAssetDto) {
    if (!dto.zoneId && !dto.custodianEmployeeId)
      throw new BadRequestException('Say where it goes or who takes it');
    if (dto.custodianEmployeeId) {
      const names = await this.employees.namesOf(tenant, [
        dto.custodianEmployeeId,
      ]);
      if (!names.has(dto.custodianEmployeeId))
        throw new BadRequestException('Assigned custodian employee not found');
    }
    return this.change(tenant, id, async (tx, asset) => {
      if (dto.zoneId) {
        const [zone] = await tx
          .select()
          .from(assetsZone)
          .where(
            and(eq(assetsZone.id, dto.zoneId), isNull(assetsZone.deletedAt)),
          );
        assertFound(zone, 'Zone');
        if (zone.branchId !== asset.branchId)
          throw new BadRequestException(
            'The zone is in another branch; a move between branches is not supported',
          );
      }
      const to = {
        zoneId: dto.zoneId ?? asset.zoneId,
        custodianEmployeeId:
          dto.custodianEmployeeId ?? asset.custodianEmployeeId,
      };
      await tx
        .update(assetsAsset)
        .set({ ...to, updatedAt: new Date() })
        .where(eq(assetsAsset.id, id));
      await tx.insert(assetsCustodyHistory).values({
        assetId: id,
        fromEmployeeId: asset.custodianEmployeeId,
        toEmployeeId: to.custodianEmployeeId,
        fromZoneId: asset.zoneId,
        toZoneId: to.zoneId,
        changedBy: tenant.userId,
        note: dto.note,
      });
      await this.record(tx, tenant, asset, 'transfer', dto);
      return { id };
    });
  }

  async maintenance(tenant: TenantContext, id: string, dto: MaintenanceDto) {
    return this.change(tenant, id, async (tx, asset) => {
      await this.record(tx, tenant, asset, 'maintenance', dto);
      return { id };
    });
  }

  /**
   * Writes the carrying amount down: Dr the loss, Cr accumulated depreciation. Depreciation must already be
   * booked up to the day, and what is left is then spread over the remaining life.
   */
  async impair(tenant: TenantContext, id: string, dto: ImpairmentDto) {
    if (!tenant.enabledFeatures.has(ACCOUNTING_FEATURE_KEY))
      throw new ConflictException(
        'Impairment posts to Accounting: turn it on first',
      );
    const amount = BigInt(dto.amountMinor);
    return this.change(tenant, id, async (tx, asset) => {
      if (asset.depreciatedThrough !== dto.date)
        throw new ConflictException(
          'Run depreciation up to that day first, then record the impairment on it',
        );
      if (
        amount >
        asset.costMinor - asset.salvageMinor - asset.depreciatedMinor
      )
        throw new ConflictException(
          'That would take the asset below its residual value',
        );
      const [category] = await tx
        .select()
        .from(assetsCategory)
        .where(eq(assetsCategory.id, asset.categoryId));
      if (!category.accumulatedLedgerId)
        throw new ConflictException('Set the category ledgers first');
      const voucher = await this.posting.postWithin(tx, {
        voucherTypeId: await this.accounting.journalVoucherTypeId(tx),
        voucherDate: dto.date,
        currency: asset.currency,
        narration: `Impairment of ${asset.assetNo}`,
        branchId: asset.branchId ?? undefined,
        source: { type: 'assets.impairment', id },
        idempotencyKey: `assets-impair:${dto.idempotencyKey}`,
        actorId: tenant.userId,
        lines: [
          { ledgerId: dto.lossLedgerId, side: 'debit', minor: amount },
          {
            ledgerId: category.accumulatedLedgerId,
            side: 'credit',
            minor: amount,
          },
        ],
      });
      if (voucher.replayed)
        throw new ConflictException('This impairment was already recorded');
      const depreciated = asset.depreciatedMinor + amount;
      await tx
        .update(assetsAsset)
        .set({
          depreciatedMinor: depreciated,
          rebasedFrom: addDay(dto.date),
          rebasedMinor: depreciated,
          updatedAt: new Date(),
        })
        .where(eq(assetsAsset.id, id));
      await this.record(
        tx,
        tenant,
        asset,
        'impairment',
        dto,
        voucher.voucher.id,
      );
      return { id, voucherId: voucher.voucher.id };
    });
  }

  /** Runs `work` on an asset in service that this person's branches reach, locked for the change. */
  private async change<T>(
    tenant: TenantContext,
    id: string,
    work: (tx: NodePgDatabase, asset: Asset) => Promise<T>,
  ) {
    const found = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .select({ branchId: assetsAsset.branchId })
        .from(assetsAsset)
        .where(and(eq(assetsAsset.id, id), isNull(assetsAsset.deletedAt)));
      return assertFound(row, 'Asset');
    });
    await this.access.assertCanPost(tenant, found.branchId);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [asset] = await tx
          .select()
          .from(assetsAsset)
          .where(eq(assetsAsset.id, id))
          .for('update');
        if (asset.status !== 'active')
          throw new ConflictException('Only an asset in service');
        return work(tx, asset);
      }),
    );
  }

  private record(
    tx: NodePgDatabase,
    tenant: TenantContext,
    asset: Asset,
    kind: 'transfer' | 'maintenance' | 'impairment',
    dto: { date: string; note?: string; amountMinor?: string },
    voucherId?: string,
  ) {
    return tx.insert(assetsEvent).values({
      assetId: asset.id,
      kind,
      eventDate: dto.date,
      note: dto.note,
      amountMinor: dto.amountMinor ? BigInt(dto.amountMinor) : null,
      currency: asset.currency,
      voucherId,
      createdBy: tenant.userId,
    });
  }
}

/** The day after, as YYYY-MM-DD. */
const addDay = (date: string) =>
  new Date(Date.parse(`${addMonths(date, 0)}T00:00:00Z`) + DAY_MS)
    .toISOString()
    .slice(0, 10);
const DAY_MS = 24 * 60 * 60 * 1000;
