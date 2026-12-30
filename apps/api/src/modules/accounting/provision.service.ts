import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { and, asc, eq, inArray, lte, sql } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AccountingSettingsService } from './settings.service';
import { AgeingService } from './ageing.service';
import { bucketLabels, DEFAULT_EDGES } from './domain/ageing';
import { lessOnAccount, requiredProvision } from './domain/provision';
import type { ReceivableCareDto } from './dto/receivable-care.dto';
import { acLedger } from './entities/ledger';
import { acParty } from './entities/party';
import { acSettings, acVoucher, acVoucherLine } from './entities/voucher';
import { acVoucherDraft } from './entities/voucher-draft';
import { acVoucherType } from './entities/voucher-type';
import { VoucherDraftsService } from './voucher-drafts.service';

const UNPOSTED = ['draft', 'submitted', 'rejected', 'failed'] as const;
const REFERENCE = 'BAD-DEBT-PROVISION';

/**
 * What the receivables are expected to lose: a rate per ageing bucket against what is already provided. Only the
 * difference is booked, as a journal draft, so it goes through whatever approval journals need.
 */
@Injectable()
export class ProvisionService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
    private readonly ageing: AgeingService,
    private readonly settings: AccountingSettingsService,
    private readonly drafts: VoucherDraftsService,
  ) {}

  async getSettings(tenant: TenantContext) {
    const { row, edges } = await this.tenantDb.withTenantDb(
      tenant,
      async (db) => ({
        row: (await db.select().from(acSettings))[0],
        edges: await this.settings.ageingEdges(db),
      }),
    );
    return {
      buckets: bucketLabels(edges ?? [...DEFAULT_EDGES]),
      provisionRatesBp: row?.provisionRatesBp ?? null,
      provisionExpenseLedgerId: row?.provisionExpenseLedgerId ?? null,
      provisionLedgerId: row?.provisionLedgerId ?? null,
      reminderDays: row?.reminderDays ?? [],
    };
  }

  async putSettings(tenant: TenantContext, dto: ReceivableCareDto) {
    const { buckets } = await this.getSettings(tenant);
    if (dto.provisionRatesBp && dto.provisionRatesBp.length !== buckets.length)
      throw new BadRequestException(
        `Give one rate for each of the ${buckets.length} ageing buckets`,
      );
    await this.tenantDb.withTenantDb(tenant, async (db) => {
      if (dto.provisionExpenseLedgerId) {
        const [ledger] = await db
          .select({ nature: acLedger.nature })
          .from(acLedger)
          .where(eq(acLedger.id, dto.provisionExpenseLedgerId));
        if (ledger?.nature !== 'expense')
          throw new BadRequestException(
            'The provision expense ledger must be an expense',
          );
      }
      if (dto.provisionLedgerId) {
        const [ledger] = await db
          .select({ nature: acLedger.nature })
          .from(acLedger)
          .where(eq(acLedger.id, dto.provisionLedgerId));
        if (ledger?.nature !== 'asset' && ledger?.nature !== 'liability')
          throw new BadRequestException(
            'The provision ledger must be an asset or a liability',
          );
      }
      await db.update(acSettings).set({
        provisionRatesBp: dto.provisionRatesBp,
        provisionExpenseLedgerId: dto.provisionExpenseLedgerId,
        provisionLedgerId: dto.provisionLedgerId,
        reminderDays: [...dto.reminderDays].sort((a, b) => a - b),
      });
    });
    return this.getSettings(tenant);
  }

  /** Company-wide: a user limited to some branches would see only part of the debt. */
  async preview(tenant: TenantContext, asOf: string) {
    if ((await this.access.scope(tenant)) !== null)
      throw new ForbiddenException(
        'The provision covers the whole company: it needs access to every branch',
      );
    const cfg = await this.getSettings(tenant);
    if (!cfg.provisionRatesBp || !cfg.provisionLedgerId)
      throw new ConflictException(
        'Set the provision rates and ledgers in the accounting settings first',
      );
    const aged = await this.ageing.ageing(tenant, {
      direction: 'receivable',
      asOf,
    });
    const net = await this.partyBalances(tenant, asOf);
    const buckets = aged.rows
      .map((row) => {
        const own = row.bucketsMinor.map(BigInt);
        const owed = net.get(row.partyId) ?? 0n;
        // Bills in excess of the ledger's balance are covered by receipts not matched to a bill.
        return lessOnAccount(own, BigInt(row.totalMinor) - owed);
      })
      .reduce(
        (sum, own) => sum.map((x, i) => x + own[i]),
        aged.totalsMinor.map(() => 0n),
      );
    // Rates set for other bucket edges would leave some bucket unprovided without saying so.
    if (cfg.provisionRatesBp.length !== buckets.length)
      throw new ConflictException(
        'The ageing buckets have changed: set the provision rates again',
      );
    const [base] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select({ currency: acSettings.baseCurrency }).from(acSettings),
    );
    const required = requiredProvision(buckets, cfg.provisionRatesBp);
    const [held] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          minor: sql<string>`coalesce(sum(${acVoucherLine.creditMinor} - ${acVoucherLine.debitMinor}), 0)`,
        })
        .from(acVoucherLine)
        .innerJoin(acVoucher, eq(acVoucher.id, acVoucherLine.voucherId))
        .where(
          and(
            eq(acVoucherLine.ledgerId, cfg.provisionLedgerId!),
            lte(acVoucher.voucherDate, asOf),
          ),
        ),
    );
    const booked = BigInt(held.minor);
    return {
      asOf,
      currency: base?.currency ?? aged.currency,
      buckets: cfg.buckets.map((label, i) => ({
        label,
        outstandingMinor: (buckets[i] ?? 0n).toString(),
        rateBp: cfg.provisionRatesBp![i],
      })),
      requiredMinor: required.toString(),
      bookedMinor: booked.toString(),
      adjustmentMinor: (required - booked).toString(),
    };
  }

  /** What each customer's ledger says it owes on that day. */
  private async partyBalances(tenant: TenantContext, asOf: string) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          partyId: acParty.id,
          net: sql<string>`sum(${acVoucherLine.debitMinor} - ${acVoucherLine.creditMinor})::text`,
        })
        .from(acParty)
        .innerJoin(
          acVoucherLine,
          eq(acVoucherLine.ledgerId, acParty.receivableLedgerId),
        )
        .innerJoin(acVoucher, eq(acVoucher.id, acVoucherLine.voucherId))
        .where(lte(acVoucher.voucherDate, asOf))
        .groupBy(acParty.id),
    );
    return new Map(rows.map((r) => [r.partyId, BigInt(r.net)]));
  }

  async book(tenant: TenantContext, asOf: string) {
    const found = await this.preview(tenant, asOf);
    const cfg = await this.getSettings(tenant);
    const change = BigInt(found.adjustmentMinor);
    if (change === 0n || !found.currency)
      throw new ConflictException('The provision is already right');
    if (!cfg.provisionExpenseLedgerId)
      throw new ConflictException('Set the provision expense ledger first');
    const { type, waiting } = await this.tenantDb.withTenantDb(
      tenant,
      async (db) => ({
        type: (
          await db
            .select({ id: acVoucherType.id })
            .from(acVoucherType)
            .where(
              and(
                eq(acVoucherType.kind, 'journal'),
                eq(acVoucherType.isActive, true),
              ),
            )
            .orderBy(asc(acVoucherType.code))
            .limit(1)
        )[0],
        waiting: (
          await db
            .select({ id: acVoucherDraft.id })
            .from(acVoucherDraft)
            .where(
              and(
                inArray(acVoucherDraft.status, [...UNPOSTED]),
                sql`${acVoucherDraft.payload} ->> 'reference' = ${REFERENCE}`,
              ),
            )
            .limit(1)
        )[0],
      }),
    );
    if (!type)
      throw new ConflictException('Install the default voucher types first');
    if (waiting)
      throw new ConflictException(
        'A provision entry is already waiting in voucher drafts',
      );
    const minor = (change < 0n ? -change : change).toString();
    const [debit, credit] =
      change > 0n
        ? [cfg.provisionExpenseLedgerId, cfg.provisionLedgerId!]
        : [cfg.provisionLedgerId!, cfg.provisionExpenseLedgerId];
    return this.drafts.create(tenant, {
      voucherTypeId: type.id,
      voucherDate: asOf,
      currency: found.currency,
      reference: REFERENCE,
      narration: `Bad debt provision as of ${asOf}`,
      lines: [
        { ledgerId: debit, side: 'debit', minor },
        { ledgerId: credit, side: 'credit', minor },
      ],
    });
  }
}
