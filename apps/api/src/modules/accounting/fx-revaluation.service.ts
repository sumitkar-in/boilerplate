import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { and, asc, eq, inArray, lte, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { AuditLogService } from '../../core/common/audit-log.service';
import { fxRounding } from '../../core/config/fx.config';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { addDays } from './domain/credit';
import { FxRuleError, type OpenForeignBill, revalue } from './domain/fx';
import type { FxRevalueBookDto, FxRevalueDto } from './dto/fx.dto';
import { acBill } from './entities/bill';
import { acFxDocument } from './entities/fx';
import { acSettings, acVoucher, acVoucherLine } from './entities/voucher';
import { acVoucherDraft } from './entities/voucher-draft';
import { acVoucherType } from './entities/voucher-type';
import { AccountingSettingsService } from './settings.service';
import { VoucherDraftsService } from './voucher-drafts.service';

const UNPOSTED = ['draft', 'submitted', 'rejected', 'failed'] as const;
const REFERENCE = 'FX-REVALUATION';

/**
 * Open foreign bills at the rate of a period end (ADR 0145). The difference is booked against a ledger of its own
 * and taken back the next day, so each bill keeps its value in the books and a payment works out its gain as before.
 */
@Injectable()
export class FxRevaluationService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
    private readonly settings: AccountingSettingsService,
    private readonly drafts: VoucherDraftsService,
    private readonly audit: AuditLogService,
  ) {}

  async preview(tenant: TenantContext, dto: FxRevalueDto) {
    await this.assertWholeCompany(tenant);
    const found = await this.tenantDb.withTenantDb(tenant, (db) =>
      this.work(db, dto),
    );
    return {
      asOf: dto.asOf,
      currency: found.base,
      rows: found.rows.map((r) => ({
        currency: r.currency,
        direction: r.direction,
        foreignMinor: r.foreignMinor.toString(),
        carriedMinor: r.carriedMinor.toString(),
        valueMinor: r.valueMinor.toString(),
        gainMinor: r.gainMinor.toString(),
      })),
      bookedMinor: found.booked.toString(),
      adjustmentMinor: found.change.toString(),
    };
  }

  /** Books what is not booked yet, and its opposite dated the next day. */
  async book(tenant: TenantContext, dto: FxRevalueBookDto) {
    await this.assertWholeCompany(tenant);
    const result = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':ac-fx-revaluation'))`,
        );
        const [waiting] = await tx
          .select({ id: acVoucherDraft.id })
          .from(acVoucherDraft)
          .where(
            and(
              inArray(acVoucherDraft.status, [...UNPOSTED]),
              sql`${acVoucherDraft.payload} ->> 'reference' = ${REFERENCE}`,
            ),
          )
          .limit(1);
        if (waiting)
          throw new ConflictException(
            'A revaluation is already waiting in voucher drafts',
          );
        const { base, change, revaluationId } = await this.work(tx, dto);
        if (change === 0n)
          throw new ConflictException('The revaluation is already right');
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
        if (!type)
          throw new ConflictException(
            'Install the default voucher types first',
          );
        const resultId = await this.settings.systemLedgerId(
          tx,
          'fx_unrealised',
        );
        const minor = (change < 0n ? -change : change).toString();
        const gain: [string, string] = [revaluationId, resultId];
        const loss: [string, string] = [resultId, revaluationId];
        const move = (
          on: 'close' | 'reverse',
          voucherDate: string,
          [debit, credit]: [string, string],
        ) =>
          this.drafts.moveWithin(tenant, tx, 'journal', {
            voucherTypeId: type.id,
            voucherDate,
            currency: base,
            reference: REFERENCE,
            clientKey: `fx-revaluation:${on}:${dto.idempotencyKey}`,
            narration:
              on === 'close'
                ? `Open foreign bills at the rates of ${dto.asOf}`
                : `Takes back the revaluation of ${dto.asOf}`,
            lines: [
              { ledgerId: debit, side: 'debit', minor },
              { ledgerId: credit, side: 'credit', minor },
            ],
          });
        const closed = await move('close', dto.asOf, change > 0n ? gain : loss);
        await move('reverse', addDays(dto.asOf, 1), change > 0n ? loss : gain);
        return {
          draftId: closed.id,
          number: closed.posted?.voucher.number ?? null,
          adjustmentMinor: change.toString(),
        };
      }),
    );
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.fx.revalue',
      metadata: { asOf: dto.asOf, draftId: result.draftId },
    });
    return result;
  }

  private async work(db: NodePgDatabase, dto: FxRevalueDto) {
    const [settings] = await db
      .select({ base: acSettings.baseCurrency })
      .from(acSettings);
    if (!settings?.base)
      throw new ConflictException('Set the accounting base currency first');
    const base = settings.base;
    const rates = new Map(dto.rates.map((r) => [r.currency, r.rate]));
    let rows: ReturnType<typeof revalue>;
    try {
      rows = revalue(
        await this.openBills(db, dto.asOf),
        rates,
        base,
        fxRounding(),
      );
    } catch (e) {
      if (e instanceof FxRuleError) throw new BadRequestException(e.message);
      throw e;
    }
    const revaluationId = await this.settings.systemLedgerId(
      db,
      'fx_revaluation',
    );
    // An earlier one was taken back the day after it, so only one made for this very day counts here.
    const [held] = await db
      .select({
        minor: sql<string>`coalesce(sum(${acVoucherLine.debitMinor} - ${acVoucherLine.creditMinor}), 0)::text`,
      })
      .from(acVoucherLine)
      .innerJoin(acVoucher, eq(acVoucher.id, acVoucherLine.voucherId))
      .where(
        and(
          eq(acVoucherLine.ledgerId, revaluationId),
          lte(acVoucher.voucherDate, dto.asOf),
        ),
      );
    const booked = BigInt(held.minor);
    const gain = rows.reduce((sum, r) => sum + r.gainMinor, 0n);
    return { base, rows, booked, change: gain - booked, revaluationId };
  }

  /** What was still owed on each foreign bill at the end of that day, whatever has been paid since. */
  private async openBills(
    db: NodePgDatabase,
    asOf: string,
  ): Promise<OpenForeignBill[]> {
    const undone = sql`EXISTS (SELECT 1 FROM ac_bill_allocations u WHERE u.reversal_of_id = a.id AND u.allocated_on <= ${asOf})`;
    const rows = await db
      .select({
        direction: acBill.direction,
        currency: acFxDocument.currency,
        foreign: sql<string>`(${acFxDocument.foreignMinor} - (SELECT COALESCE(sum(s.foreign_minor), 0) FROM ac_fx_settlements s
          JOIN ac_bill_allocations a ON a.id = s.allocation_id
          WHERE s.bill_voucher_id = ${acBill.voucherId} AND a.allocated_on <= ${asOf} AND NOT ${undone}))::text`,
        carried: sql<string>`(${acBill.amountMinor} - (SELECT COALESCE(sum(a.amount_minor), 0) FROM ac_bill_allocations a
          WHERE a.bill_id = ${acBill.id} AND a.reversal_of_id IS NULL AND a.allocated_on <= ${asOf} AND NOT ${undone}))::text`,
      })
      .from(acFxDocument)
      .innerJoin(acBill, eq(acBill.voucherId, acFxDocument.voucherId))
      .where(
        and(
          lte(acBill.billDate, asOf),
          sql`NOT EXISTS (SELECT 1 FROM ac_vouchers r WHERE r.reversal_of_id = ${acBill.voucherId} AND r.voucher_date <= ${asOf})`,
        ),
      );
    return rows
      .map((r) => ({
        direction: r.direction as OpenForeignBill['direction'],
        currency: r.currency,
        foreignMinor: BigInt(r.foreign),
        carriedMinor: BigInt(r.carried),
      }))
      .filter((r) => r.foreignMinor > 0n);
  }

  private async assertWholeCompany(tenant: TenantContext) {
    if ((await this.access.scope(tenant)) !== null)
      throw new ForbiddenException(
        'The revaluation covers the whole company: it needs access to every branch',
      );
  }
}
