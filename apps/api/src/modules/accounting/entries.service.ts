import { BranchAccessService } from '../../core/org';
import { scopeCondition } from './branch-scope';
import { BadRequestException, Injectable } from '@nestjs/common';
import { and, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { listAndCount } from '../../core/common/crud/crud.helpers';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AllocationsService } from './allocations.service';
import type { EntryQueryDto } from './dto/entry-query.dto';
import type { ExpenseDto, IncomeDto } from './dto/invoice.dto';
import { acBill } from './entities/bill';
import { acParty } from './entities/party';
import { acLedger } from './entities/ledger';
import { acVoucher, acVoucherLine } from './entities/voucher';
import { acVoucherDraft, type EntryInput } from './entities/voucher-draft';
import { InvoicesService } from './invoices.service';
import { VoucherDraftsService } from './voucher-drafts.service';

export type EntryKind = 'expense' | 'income';

/** Expense and income entries: drafts until posted, listed with what is still unpaid. */
@Injectable()
export class EntriesService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly invoices: InvoicesService,
    private readonly drafts: VoucherDraftsService,
    private readonly allocations: AllocationsService,
    private readonly access: BranchAccessService,
  ) {}

  async create(
    tenant: TenantContext,
    kind: EntryKind,
    dto: ExpenseDto | IncomeDto,
  ) {
    return this.drafts.raise(tenant, await this.request(tenant, kind, dto));
  }

  async revise(
    tenant: TenantContext,
    kind: EntryKind,
    id: string,
    dto: ExpenseDto | IncomeDto,
  ) {
    return this.drafts.revise(
      tenant,
      id,
      await this.request(tenant, kind, dto),
    );
  }

  private async request(
    tenant: TenantContext,
    kind: EntryKind,
    dto: ExpenseDto | IncomeDto,
  ) {
    const { date, narration, idempotencyKey, ...rest } = dto;
    const input = await this.invoices.resolveEntry(tenant, kind, rest);
    this.assertOnePayment(kind, input);
    return {
      kind,
      date,
      narration,
      idempotencyKey,
      document: { type: kind, input },
    };
  }

  private assertOnePayment(kind: EntryKind, input: EntryInput) {
    const money =
      kind === 'expense' ? input.paidFromLedgerId : input.receivedIntoLedgerId;
    if (!!money === !!input.partyId)
      throw new BadRequestException(
        'Give either the cash or bank account, or a party on credit',
      );
  }

  /** What posted entries of one kind came to, account by account, over the dates asked for. */
  async report(tenant: TenantContext, kind: EntryKind, query: EntryQueryDto) {
    const limited = scopeCondition(
      acVoucherDraft.branchId,
      await this.access.scope(tenant),
    );
    // An expense is the debit to an expense account; income is the credit to an income one.
    const amount =
      kind === 'expense'
        ? sql`${acVoucherLine.debitMinor} - ${acVoucherLine.creditMinor}`
        : sql`${acVoucherLine.creditMinor} - ${acVoucherLine.debitMinor}`;
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          ledgerId: acLedger.id,
          name: acLedger.name,
          count: sql<number>`count(DISTINCT ${acVoucherDraft.id})::int`,
          totalMinor: sql<string>`sum(${amount})::text`,
        })
        .from(acVoucherDraft)
        .innerJoin(
          acVoucherLine,
          eq(acVoucherLine.voucherId, acVoucherDraft.voucherId),
        )
        .innerJoin(acLedger, eq(acLedger.id, acVoucherLine.ledgerId))
        .where(
          and(
            eq(acVoucherDraft.kind, kind),
            eq(acVoucherDraft.status, 'posted'),
            eq(acLedger.nature, kind),
            limited,
            query.from
              ? gte(acVoucherDraft.voucherDate, query.from)
              : undefined,
            query.to ? lte(acVoucherDraft.voucherDate, query.to) : undefined,
            sql`NOT EXISTS (SELECT 1 FROM ac_vouchers r WHERE r.reversal_of_id = ${acVoucherDraft.voucherId})`,
          ),
        )
        .groupBy(acLedger.id, acLedger.name)
        .orderBy(acLedger.name),
    );
    return { rows };
  }

  async list(tenant: TenantContext, kind: EntryKind, query: EntryQueryDto) {
    const limited = scopeCondition(
      acVoucherDraft.branchId,
      await this.access.scope(tenant),
    );
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const page = await listAndCount(
        db,
        acVoucherDraft,
        { ...query, search: undefined },
        {
          fields: {
            voucherDate: acVoucherDraft.voucherDate,
            createdAt: acVoucherDraft.createdAt,
          },
          defaultSort: { field: 'createdAt', direction: 'desc' },
        },
        [
          and(
            eq(acVoucherDraft.kind, kind),
            query.status ? eq(acVoucherDraft.status, query.status) : undefined,
            limited,
            query.from
              ? gte(acVoucherDraft.voucherDate, query.from)
              : undefined,
            query.to ? lte(acVoucherDraft.voucherDate, query.to) : undefined,
            query.search ? matching(query.search) : undefined,
          )!,
        ],
      );
      const vouchers = page.rows.flatMap((r) => r.voucherId ?? []);
      const posted = vouchers.length
        ? await db
            .select({ id: acVoucher.id, number: acVoucher.number })
            .from(acVoucher)
            .where(inArray(acVoucher.id, vouchers))
        : [];
      const bills = vouchers.length
        ? await db
            .select()
            .from(acBill)
            .where(inArray(acBill.voucherId, vouchers))
        : [];
      const owed = await this.allocations.outstandingOfBills(db, bills);
      const parties = await db
        .select({ id: acParty.id, name: acParty.name })
        .from(acParty)
        .where(
          inArray(
            acParty.id,
            page.rows.flatMap((r) => input(r)?.partyId ?? []),
          ),
        );
      return {
        ...page,
        rows: page.rows.map((r) => {
          const bill = bills.find((b) => b.voucherId === r.voucherId);
          return {
            id: r.id,
            date: r.voucherDate,
            status: r.status,
            number: posted.find((v) => v.id === r.voucherId)?.number ?? null,
            voucherId: r.voucherId,
            party:
              parties.find((p) => p.id === input(r)?.partyId)?.name ?? null,
            narration: r.payload.narration ?? null,
            totalMinor: r.totalMinor.toString(),
            outstandingMinor: bill ? owed.get(bill.id)!.toString() : null,
            currency: r.currency,
            createdBy: r.createdBy,
            input: input(r),
          };
        }),
      };
    });
  }
}

function input(row: typeof acVoucherDraft.$inferSelect): EntryInput | null {
  const { document } = row.payload;
  return document && 'input' in document ? document.input : null;
}

/** Entries whose narration, bill number or party name holds the text. */
function matching(text: string) {
  const like = `%${text.replace(/[\\%_]/g, '\\$&')}%`;
  return sql`(${acVoucherDraft.payload} ->> 'narration' ILIKE ${like}
    OR ${acVoucherDraft.payload} #>> '{document,input,billNo}' ILIKE ${like}
    OR EXISTS (SELECT 1 FROM ${acParty} WHERE ${acParty.id}::text = ${acVoucherDraft.payload} #>> '{document,input,partyId}' AND ${acParty.name} ILIKE ${like}))`;
}
