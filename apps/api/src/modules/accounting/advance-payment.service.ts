import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { assertNotBackdated } from './backdating-check';
import { cashLedgers } from './cash-ledgers';
import { DraftApprovalService } from './draft-approval.service';
import type { AdvancePaymentDto } from './dto/advance-payment.dto';
import { acParty } from './entities/party';
import { acSettings } from './entities/voucher';
import { acVoucherType } from './entities/voucher-type';
import { PostingService } from './posting.service';
import { WithholdingService } from './withholding.service';

/**
 * Pays a supplier ahead of any bill and deducts TDS in the same voucher. The advance stays open at the
 * gross amount; a later bill under the same section does not deduct on it again.
 */
@Injectable()
export class AdvancePaymentService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly posting: PostingService,
    private readonly withholding: WithholdingService,
    private readonly access: BranchAccessService,
    private readonly approval: DraftApprovalService,
  ) {}

  async pay(tenant: TenantContext, dto: AdvancePaymentDto) {
    const found = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [party] = await db
        .select()
        .from(acParty)
        .where(eq(acParty.id, dto.partyId));
      if (!party) throw new NotFoundException('Party not found');
      if (!party.payableLedgerId)
        throw new ConflictException('The party has no payable ledger');
      const [type] = await db
        .select({ id: acVoucherType.id })
        .from(acVoucherType)
        .where(
          and(
            eq(acVoucherType.kind, 'payment'),
            eq(acVoucherType.isActive, true),
          ),
        )
        .orderBy(asc(acVoucherType.code))
        .limit(1);
      const [settings] = await db
        .select({ currency: acSettings.baseCurrency })
        .from(acSettings);
      if (!type || !settings?.currency)
        throw new ConflictException('Set up voucher types and currency first');
      return {
        payable: party.payableLedgerId,
        typeId: type.id,
        currency: settings.currency,
      };
    });
    await this.access.assertCanPost(tenant, dto.branchId);
    await this.approval.assertDirectPost(tenant, found.typeId);
    const gross = BigInt(dto.amountMinor);
    const result = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await assertNotBackdated(tx, dto.date);
        if (!(await cashLedgers(tx)).some((l) => l.id === dto.moneyLedgerId))
          throw new BadRequestException('Choose a cash or bank ledger');
        const plan = await this.withholding.plan(tx, {
          sectionCode: dto.sectionCode,
          kind: 'tds',
          partyId: dto.partyId,
          date: dto.date,
          currency: found.currency,
          baseMinor: gross,
          onAdvance: true,
          idempotencyKey: dto.idempotencyKey,
        });
        const tax =
          plan.amountMinor > 0n
            ? [
                {
                  ledgerId: plan.ledgerId,
                  side: 'credit' as const,
                  minor: plan.amountMinor,
                  narration: plan.narration,
                },
              ]
            : [];
        return this.posting.postWithin(tx, {
          voucherTypeId: found.typeId,
          voucherDate: dto.date,
          currency: found.currency,
          narration: 'Advance payment',
          reference: dto.reference,
          branchId: dto.branchId,
          idempotencyKey: dto.idempotencyKey,
          lines: [
            { ledgerId: found.payable, side: 'debit', minor: gross },
            {
              ledgerId: dto.moneyLedgerId,
              side: 'credit',
              minor: gross - plan.amountMinor,
            },
            ...tax,
          ],
          actorId: tenant.userId,
          afterPost: (t, voucher) =>
            this.withholding.record(t, voucher.id, plan),
        });
      }),
    );
    if (!result.replayed) await this.posting.auditPosted(tenant, result);
    return {
      voucherId: result.voucher.id,
      number: result.voucher.number,
      replayed: result.replayed,
    };
  }
}
