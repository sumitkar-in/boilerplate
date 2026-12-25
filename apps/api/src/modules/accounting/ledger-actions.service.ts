import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { and, eq, gt, notExists, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { AuditLogService } from '../../core/common/audit-log.service';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { BANK_OPENING_SOURCE } from './domain/bank-account';
import {
  assertOpeningDate,
  OPENING_SOURCE,
  OpeningRuleError,
} from './domain/opening';
import type {
  LedgerMergeDto,
  LedgerOpeningDto,
} from './dto/ledger-actions.dto';
import { acLedger } from './entities/ledger';
import { acSettings, acVoucher, acVoucherLine } from './entities/voucher';
import { acVoucherType } from './entities/voucher-type';
import { ledgerUse } from './ledger-use';
import { PostingService } from './posting.service';
import { AccountingSettingsService } from './settings.service';

export const LEDGER_OPENING_SOURCE = 'accounting.ledger-opening';
export const LEDGER_MERGE_SOURCE = 'accounting.ledger-merge';
const OPENING_SOURCES = [
  OPENING_SOURCE,
  BANK_OPENING_SOURCE,
  LEDGER_OPENING_SOURCE,
];

/** Opening balance and merge of a plain ledger. Both only ever post vouchers: no line is edited or moved. */
@Injectable()
export class LedgerActionsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly posting: PostingService,
    private readonly settings: AccountingSettingsService,
    private readonly access: BranchAccessService,
    private readonly audit: AuditLogService,
  ) {}

  async opening(tenant: TenantContext, id: string, dto: LedgerOpeningDto) {
    await this.access.assertCanPost(tenant, dto.branchId);
    const result = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const ledger = await this.plain(tx, id);
        if (ledger.nature === 'income' || ledger.nature === 'expense')
          throw new BadRequestException(
            'Income and expense start each year at zero: they take no opening balance',
          );
        const openingLedgerId = await this.settings.systemLedgerId(
          tx,
          'opening_balance',
        );
        if (openingLedgerId === id)
          throw new BadRequestException('This is the opening balance ledger');
        await this.assertFirstOpening(tx, id, dto);
        await this.assertBeforeTrading(tx, dto.date);
        const other = dto.side === 'debit' ? 'credit' : 'debit';
        const minor = BigInt(dto.amountMinor);
        return this.posting.postWithin(tx, {
          ...(await this.journal(tx)),
          voucherDate: dto.date,
          narration: 'Opening balance',
          branchId: dto.branchId,
          source: { type: LEDGER_OPENING_SOURCE, id },
          idempotencyKey: dto.idempotencyKey,
          actorId: tenant.userId,
          lines: [
            { ledgerId: id, side: dto.side, minor },
            { ledgerId: openingLedgerId, side: other, minor },
          ],
        });
      }),
    );
    if (!result.replayed)
      await this.log(tenant, 'accounting.ledger.opening-balance', {
        ledgerId: id,
        voucherId: result.voucher.id,
      });
    return { voucherId: result.voucher.id, number: result.voucher.number };
  }

  /**
   * Moves the balance to another ledger with one journal per branch, then switches the source off. History
   * stays where it was posted. Running it again finds nothing left to move.
   */
  async merge(tenant: TenantContext, id: string, dto: LedgerMergeDto) {
    if ((await this.access.scope(tenant)) !== null)
      throw new ForbiddenException(
        'Merging moves every branch: it needs access to all of them',
      );
    if (id === dto.targetId)
      throw new BadRequestException('Choose a different ledger to merge into');
    const vouchers = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const source = await this.plain(tx, id);
        const [target] = await tx
          .select()
          .from(acLedger)
          .where(eq(acLedger.id, dto.targetId))
          .for('update');
        assertFound(target, 'Ledger');
        if (!target.isActive)
          throw new BadRequestException('The target ledger is inactive');
        if (target.nature !== source.nature)
          throw new BadRequestException(
            'Only ledgers of the same nature can be merged',
          );
        const use = await ledgerUse(tx, id);
        if (use)
          throw new ConflictException(
            `This ledger is used by ${use}, so it cannot be merged`,
          );
        const [later] = await tx
          .select({ id: acVoucher.id })
          .from(acVoucher)
          .innerJoin(acVoucherLine, eq(acVoucherLine.voucherId, acVoucher.id))
          .where(
            and(
              eq(acVoucherLine.ledgerId, id),
              gt(acVoucher.voucherDate, dto.date),
            ),
          )
          .limit(1);
        if (later)
          throw new BadRequestException(
            'The ledger has entries after this date: merge on or after the last one',
          );
        const balances = await tx
          .select({
            branchId: acVoucher.branchId,
            net: sql<string>`sum(${acVoucherLine.debitMinor} - ${acVoucherLine.creditMinor})`,
          })
          .from(acVoucherLine)
          .innerJoin(acVoucher, eq(acVoucher.id, acVoucherLine.voucherId))
          .where(eq(acVoucherLine.ledgerId, id))
          .groupBy(acVoucher.branchId);
        // The ledger's own requirements must not stop it being emptied.
        await tx
          .update(acLedger)
          .set({
            isActive: true,
            requiresBranch: false,
            requiresCostCentre: false,
          })
          .where(eq(acLedger.id, id));
        const posted: string[] = [];
        for (const { branchId, net } of balances) {
          const value = BigInt(net);
          if (value === 0n) continue;
          const minor = value > 0n ? value : -value;
          const out = value > 0n ? 'credit' : 'debit';
          const { voucher } = await this.posting.postWithin(tx, {
            ...(await this.journal(tx)),
            voucherDate: dto.date,
            narration: `Merge of ${source.code} into ${target.code}`,
            branchId: branchId ?? undefined,
            source: { type: LEDGER_MERGE_SOURCE, id },
            idempotencyKey: `${dto.idempotencyKey}:${branchId ?? 'none'}`,
            actorId: tenant.userId,
            lines: [
              { ledgerId: id, side: out, minor },
              {
                ledgerId: target.id,
                side: out === 'credit' ? 'debit' : 'credit',
                minor,
              },
            ],
          });
          posted.push(voucher.id);
        }
        await tx
          .update(acLedger)
          .set({ isActive: false, updatedAt: new Date() })
          .where(eq(acLedger.id, id));
        return posted;
      }),
    );
    await this.log(tenant, 'accounting.ledger.merge', {
      ledgerId: id,
      targetId: dto.targetId,
      voucherIds: vouchers,
    });
    return { voucherIds: vouchers };
  }

  /** A ledger that is nobody else's: party, bank and system ledgers have their own flows. */
  private async plain(tx: NodePgDatabase, id: string) {
    const [ledger] = await tx
      .select()
      .from(acLedger)
      .where(eq(acLedger.id, id))
      .for('update');
    assertFound(ledger, 'Ledger');
    if (ledger.isSystem)
      throw new ConflictException('System ledgers cannot be used for this');
    const use = await ledgerUse(tx, id);
    if (use === 'a party' || use === 'a bank account')
      throw new ConflictException(
        `This ledger belongs to ${use}: enter it there`,
      );
    return ledger;
  }

  private async assertFirstOpening(
    tx: NodePgDatabase,
    id: string,
    dto: LedgerOpeningDto,
  ) {
    const live = await tx
      .select({ key: acVoucher.idempotencyKey })
      .from(acVoucher)
      .where(
        and(
          eq(acVoucher.sourceType, LEDGER_OPENING_SOURCE),
          eq(acVoucher.sourceId, id),
          // Without a branch named, posting may fill one in, so any earlier opening counts.
          dto.branchId ? eq(acVoucher.branchId, dto.branchId) : undefined,
          notExists(
            tx
              .select({ one: sql`1` })
              .from(sql`ac_vouchers r`)
              .where(sql`r.reversal_of_id = ${acVoucher.id}`),
          ),
        ),
      );
    if (live.length && !live.some((v) => v.key === dto.idempotencyKey))
      throw new ConflictException(
        'This ledger already has an opening balance. Reverse that voucher to correct it',
      );
  }

  private async assertBeforeTrading(tx: NodePgDatabase, date: string) {
    const [first] = await tx
      .select({ date: sql<string | null>`min(${acVoucher.voucherDate})` })
      .from(acVoucher)
      .where(
        and(
          sql`coalesce(${acVoucher.sourceType}, '') NOT IN ${OPENING_SOURCES}`,
          notExists(
            tx
              .select({ one: sql`1` })
              .from(sql`ac_vouchers o`)
              .where(
                sql`o.id = ${acVoucher.reversalOfId} AND o.source_type IN ${OPENING_SOURCES}`,
              ),
          ),
        ),
      );
    try {
      assertOpeningDate(date, first?.date ?? null);
    } catch (e) {
      if (e instanceof OpeningRuleError)
        throw new BadRequestException(e.message);
      throw e;
    }
  }

  private async journal(tx: NodePgDatabase) {
    const [base] = await tx
      .select({ c: acSettings.baseCurrency })
      .from(acSettings);
    if (!base?.c)
      throw new ConflictException(
        'Set the accounting base currency before posting',
      );
    const [type] = await tx
      .select({ id: acVoucherType.id })
      .from(acVoucherType)
      .where(
        and(
          eq(acVoucherType.kind, 'journal'),
          eq(acVoucherType.isActive, true),
        ),
      )
      .orderBy(acVoucherType.code)
      .limit(1);
    if (!type)
      throw new ConflictException(
        'No active journal voucher type. Install the default voucher types first',
      );
    return { voucherTypeId: type.id, currency: base.c };
  }

  private log(
    tenant: TenantContext,
    action: string,
    metadata: Record<string, unknown>,
  ) {
    return this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action,
      metadata,
    });
  }
}
