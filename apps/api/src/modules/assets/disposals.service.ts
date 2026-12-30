import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { ACCOUNTING_FEATURE_KEY } from '@boilerplate/contracts';
import { eq } from 'drizzle-orm';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { currency } from '../../core/money';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AccountingSettingsService, PostingService } from '../accounting';
import { AssetsSettingsService } from './assets-settings.service';
import {
  AssetRuleError,
  depreciationFor,
  disposalJournal,
  disposalResult,
  type DisposalResult,
} from './domain/depreciation';
import type { DisposeDto } from './dto/assets-actions.dto';
import { assetsAsset, assetsDisposal } from './entities/asset';
import { assetsCategory } from './entities/category';

@Injectable()
export class DisposalsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly posting: PostingService,
    private readonly accounting: AccountingSettingsService,
    private readonly access: BranchAccessService,
    private readonly settings: AssetsSettingsService,
  ) {}

  /**
   * Retires an asset. Depreciation up to the disposal day is added in the same journal, then the cost and the
   * accumulated depreciation come off and the proceeds come in; what is left is the gain or loss. A disposed asset
   * is read-only, and the whole thing rolls back if the books refuse (locked period, unmapped ledger).
   */
  async dispose(tenant: TenantContext, id: string, dto: DisposeDto) {
    if (!tenant.enabledFeatures.has(ACCOUNTING_FEATURE_KEY))
      throw new ConflictException(
        'Disposals post to Accounting: turn it on first',
      );
    const proceeds = BigInt(dto.proceedsMinor ?? '0');
    if (proceeds > 0n && !dto.proceedsLedgerId)
      throw new BadRequestException('Name the ledger the proceeds go to');
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [asset] = await tx
          .select()
          .from(assetsAsset)
          .where(eq(assetsAsset.id, id))
          .for('update');
        assertFound(asset, 'Asset');
        if (asset.status !== 'active')
          throw new ConflictException(
            asset.status === 'disposed'
              ? 'This asset is already disposed'
              : 'Only an asset in service can be disposed',
          );
        if (dto.disposedOn < asset.startDate!)
          throw new BadRequestException(
            'The disposal cannot be before depreciation started',
          );
        if (
          asset.depreciatedThrough &&
          dto.disposedOn < asset.depreciatedThrough
        )
          throw new ConflictException(
            `Depreciation already runs through ${asset.depreciatedThrough}: dispose on or after that day`,
          );
        await this.access.assertCanPost(tenant, asset.branchId);
        const [category] = await tx
          .select()
          .from(assetsCategory)
          .where(eq(assetsCategory.id, asset.categoryId));
        const { gainLossLedgerId, roundingMode } = await this.settings.read(tx);
        const yearStartMonth = await this.accounting.fiscalYearStartMonth(tx);
        if (
          !category.assetLedgerId ||
          !category.accumulatedLedgerId ||
          !category.expenseLedgerId ||
          !gainLossLedgerId
        )
          throw new ConflictException(
            'Set the category ledgers and the gain or loss ledger before disposing an asset',
          );

        const catchup = depreciationFor(
          {
            method: asset.method as 'slm' | 'wdv',
            costMinor: asset.costMinor,
            salvageMinor: asset.salvageMinor,
            startDate: asset.startDate!,
            lifeMonths: asset.lifeMonths,
            rateBp: asset.rateBp,
            depreciatedMinor: asset.depreciatedMinor,
            depreciatedThrough: asset.depreciatedThrough,
            rebasedFrom: asset.rebasedFrom,
            rebasedMinor: asset.rebasedMinor,
            yearStartMonth,
            currency: currency(asset.currency),
          },
          dto.disposedOn,
          roundingMode,
        );
        const depreciated = asset.depreciatedMinor + catchup;
        let result: DisposalResult;
        try {
          result = disposalResult(asset.costMinor, depreciated, proceeds);
        } catch (e) {
          if (e instanceof AssetRuleError)
            throw new BadRequestException(e.message);
          throw e;
        }
        const lines = [
          ...(catchup > 0n
            ? [
                {
                  ledgerId: category.expenseLedgerId,
                  side: 'debit' as const,
                  minor: catchup,
                },
                {
                  ledgerId: category.accumulatedLedgerId,
                  side: 'credit' as const,
                  minor: catchup,
                },
              ]
            : []),
          ...disposalJournal({
            costMinor: asset.costMinor,
            depreciatedMinor: depreciated,
            proceedsMinor: proceeds,
            assetLedgerId: category.assetLedgerId,
            accumulatedLedgerId: category.accumulatedLedgerId,
            proceedsLedgerId: dto.proceedsLedgerId ?? category.assetLedgerId,
            gainLossLedgerId,
          }),
        ];
        const posted = await this.posting.postWithin(tx, {
          voucherTypeId: await this.accounting.journalVoucherTypeId(tx),
          voucherDate: dto.disposedOn,
          currency: asset.currency,
          narration: `Disposal of ${asset.assetNo} (${dto.method})`,
          branchId: asset.branchId ?? undefined,
          source: { type: 'assets.disposal', id: asset.id },
          idempotencyKey: `assets-dispose:${dto.idempotencyKey}`,
          actorId: tenant.userId,
          lines,
        });
        await tx.insert(assetsDisposal).values({
          assetId: asset.id,
          method: dto.method,
          disposedOn: dto.disposedOn,
          proceedsMinor: proceeds,
          catchupMinor: catchup,
          bookValueMinor: result.bookValueMinor,
          gainLossMinor: result.gainLossMinor,
          voucherId: posted.voucher.id,
          createdBy: tenant.userId,
        });
        await tx
          .update(assetsAsset)
          .set({
            status: 'disposed',
            depreciatedMinor: depreciated,
            depreciatedThrough: dto.disposedOn,
            updatedAt: new Date(),
          })
          .where(eq(assetsAsset.id, asset.id));
        return {
          assetId: asset.id,
          voucherId: posted.voucher.id,
          bookValueMinor: result.bookValueMinor.toString(),
          gainLossMinor: result.gainLossMinor.toString(),
        };
      }),
    );
  }
}
