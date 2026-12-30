import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { and, asc, eq, notExists, sql } from 'drizzle-orm';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { AuditLogService } from '../../core/common/audit-log.service';
import { BranchAccessService } from '../../core/org';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  OPENING_SOURCE,
  OpeningRuleError,
  assertOpeningDate,
  openingLines,
} from './domain/opening';
import type { DraftLine } from './domain/voucher';
import type { PartyOpeningDto } from './dto/party-opening.dto';
import { acBill } from './entities/bill';
import { acParty } from './entities/party';
import { acSettings, acVoucher } from './entities/voucher';
import { acVoucherType } from './entities/voucher-type';
import { PostingService } from './posting.service';
import { AccountingSettingsService } from './settings.service';
import { postResultToApi } from './vouchers.service';

/** A party's balance at the start of the books, posted as a dated opening voucher through the one posting path. */
@Injectable()
export class PartyOpeningService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly posting: PostingService,
    private readonly settings: AccountingSettingsService,
    private readonly audit: AuditLogService,
    private readonly access: BranchAccessService,
  ) {}

  async post(tenant: TenantContext, partyId: string, dto: PartyOpeningDto) {
    await this.access.assertCanPost(tenant, dto.branchId);
    const result = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        // Serialises two opening balances for the same party, so the "only one" check below cannot race.
        const [party] = await tx
          .select()
          .from(acParty)
          .where(eq(acParty.id, partyId))
          .for('update');
        assertFound(party, 'Party');
        if (!party.isActive) {
          throw new BadRequestException('The party is inactive');
        }
        const sells = dto.side === 'receivable';
        const allowed = sells ? ['customer', 'both'] : ['vendor', 'both'];
        if (!allowed.includes(party.kind)) {
          throw new BadRequestException(
            `A ${dto.side} balance needs a ${sells ? 'customer' : 'vendor'} party, not a ${party.kind}`,
          );
        }
        const partyLedgerId = sells
          ? party.receivableLedgerId
          : party.payableLedgerId;
        if (!partyLedgerId) {
          throw new ConflictException('The party has no ledger for this side');
        }

        // Either one opening balance, or one for each bill that was still open. A retry replays instead of failing.
        const live = await tx
          .select({ key: acVoucher.idempotencyKey, billNo: acBill.billNo })
          .from(acVoucher)
          .leftJoin(acBill, eq(acBill.voucherId, acVoucher.id))
          .where(
            and(
              eq(acVoucher.sourceType, OPENING_SOURCE),
              eq(acVoucher.sourceId, partyId),
              notExists(
                tx
                  .select({ one: sql`1` })
                  .from(sql`ac_vouchers r`)
                  .where(sql`r.reversal_of_id = ${acVoucher.id}`),
              ),
            ),
          );
        if (!live.some((v) => v.key === dto.idempotencyKey)) {
          if (live.length > 0 && !dto.billNo)
            throw new ConflictException(
              'This party already has an opening balance. Give a bill number to add another open bill, or reverse that voucher to correct it',
            );
          if (dto.billNo && live.some((v) => v.billNo === dto.billNo))
            throw new ConflictException(
              `Bill ${dto.billNo} is already among this party's opening balances`,
            );
        }

        const [first] = await tx
          .select({ date: sql<string | null>`min(${acVoucher.voucherDate})` })
          .from(acVoucher)
          .where(
            and(
              sql`${acVoucher.sourceType} IS DISTINCT FROM ${OPENING_SOURCE}`,
              notExists(
                tx
                  .select({ one: sql`1` })
                  .from(sql`ac_vouchers o`)
                  .where(
                    sql`o.id = ${acVoucher.reversalOfId} AND o.source_type = ${OPENING_SOURCE}`,
                  ),
              ),
            ),
          );

        const [base] = await tx
          .select({ c: acSettings.baseCurrency })
          .from(acSettings);
        if (!base?.c) {
          throw new ConflictException(
            'Set the accounting base currency before posting',
          );
        }
        const [type] = await tx
          .select({ id: acVoucherType.id })
          .from(acVoucherType)
          .where(
            and(
              eq(acVoucherType.kind, 'journal'),
              eq(acVoucherType.isActive, true),
            ),
          )
          .orderBy(asc(acVoucherType.code))
          .limit(1);
        if (!type) {
          throw new ConflictException(
            'No active journal voucher type. Install the default voucher types first',
          );
        }
        const openingLedgerId = await this.settings.systemLedgerId(
          tx,
          'opening_balance',
        );

        let lines: DraftLine[];
        try {
          assertOpeningDate(dto.date, first?.date ?? null);
          lines = openingLines({
            partyLedgerId,
            openingLedgerId,
            side: dto.side,
            balance: dto.balance,
            minor: BigInt(dto.amountMinor),
            billNo: dto.billNo,
            dueDate:
              dto.balance === 'owed' ? (dto.dueDate ?? dto.date) : dto.dueDate,
          });
        } catch (e) {
          if (e instanceof OpeningRuleError)
            throw new BadRequestException(e.message);
          throw e;
        }
        return this.posting.postWithin(tx, {
          voucherTypeId: type.id,
          voucherDate: dto.date,
          currency: base.c,
          narration: 'Opening balance',
          branchId: dto.branchId,
          source: { type: OPENING_SOURCE, id: partyId },
          idempotencyKey: dto.idempotencyKey,
          lines,
          actorId: tenant.userId,
        });
      }),
    );
    if (!result.replayed) {
      // Written after commit (the core audit store is another transaction); ids only, never amounts.
      await this.audit.log({
        tenantId: tenant.tenantId,
        userId: tenant.userId,
        action: 'accounting.party.opening-balance',
        metadata: {
          partyId,
          voucherId: result.voucher.id,
          number: result.voucher.number,
        },
      });
    }
    return postResultToApi(result);
  }
}
