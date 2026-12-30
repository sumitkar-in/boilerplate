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
import {
  AccountingSettingsService,
  PostingService,
  TaxDocumentsService,
  TaxService,
} from '../accounting';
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
    private readonly taxes: TaxService,
    private readonly documents: TaxDocumentsService,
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
    if (dto.taxCodeId && proceeds === 0n)
      throw new BadRequestException('Tax is charged on a sale with proceeds');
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
        const sale = dto.taxCodeId
          ? await this.taxed(tenant, dto, proceeds, asset)
          : undefined;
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
          // The buyer pays the tax on top; it is owed on, so it is no part of the gain.
          ...(sale?.tax ?? []).flatMap((t) => [
            {
              ledgerId: dto.proceedsLedgerId!,
              side: 'debit' as const,
              minor: t.minor,
            },
            { ledgerId: t.ledgerId, side: 'credit' as const, minor: t.minor },
          ]),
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
          taxLines: sale?.taxLines,
          taxDocument: sale?.taxDocument,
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

  /** The tax on the sale of an asset, and the document the GST returns list it by. */
  private async taxed(
    tenant: TenantContext,
    dto: DisposeDto,
    proceeds: bigint,
    asset: typeof assetsAsset.$inferSelect,
  ) {
    const common = {
      date: dto.disposedOn,
      partyId: dto.partyId,
      branchId: asset.branchId ?? undefined,
    };
    const plan = await this.taxes.planDocument(tenant, {
      ...common,
      docKind: 'sales',
      currency: asset.currency,
      items: [{ amount: proceeds, taxCodeId: dto.taxCodeId }],
      counterpartyIsLocal: !dto.partyId,
      // The gain or loss is worked out on proceeds without tax.
      priceInclusive: false,
      itemLedgerIds: [dto.proceedsLedgerId!],
    });
    const taxDocument = await this.documents.describe(tenant, {
      ...common,
      kind: 'sales',
      taxLines: plan?.taxLines,
      items: [
        {
          taxCodeId: dto.taxCodeId,
          hsnCode: dto.hsnCode,
          quantity: '1',
          taxableMinor: proceeds,
        },
      ],
    });
    return {
      tax: plan?.ledgerLines ?? [],
      taxLines: plan?.taxLines,
      taxDocument,
    };
  }
}
