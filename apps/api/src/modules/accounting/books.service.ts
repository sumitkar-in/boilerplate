import { Injectable } from '@nestjs/common';
import {
  and,
  asc,
  eq,
  gte,
  inArray,
  lt,
  lte,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import { branchCondition } from './branch-scope';
import { dailyBalances } from './domain/daily-book';
import type { DailyBookQueryDto } from './dto/daily-book.dto';
import { acVoucher, acVoucherLine } from './entities/voucher';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { acBankAccount } from './entities/bank-account';
import { acGroup } from './entities/group';
import { acLedger } from './entities/ledger';

/** Which ledgers the cash book and the bank book are kept on. */
@Injectable()
export class BooksService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
  ) {}

  /** Ledgers under the chart's cash or bank group, however deep; a registered bank account counts too. */
  async ledgers(tenant: TenantContext, kind: 'cash' | 'bank') {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const groups = await db
        .select({
          id: acGroup.id,
          parentId: acGroup.parentId,
          templateCode: acGroup.templateCode,
        })
        .from(acGroup);
      const inBook = new Set(
        groups.filter((g) => g.templateCode === kind).map((g) => g.id),
      );
      for (let size = -1; size !== inBook.size;) {
        size = inBook.size;
        for (const g of groups)
          if (g.parentId && inBook.has(g.parentId)) inBook.add(g.id);
      }
      const linked =
        kind === 'bank'
          ? await db
              .select({ ledgerId: acBankAccount.ledgerId })
              .from(acBankAccount)
          : [];
      if (inBook.size === 0 && linked.length === 0) return { rows: [] };
      const rows = await db
        .select({
          id: acLedger.id,
          code: acLedger.code,
          name: acLedger.name,
          balanceMinor: sql<string>`(select coalesce(sum(l.debit_minor - l.credit_minor), 0)::text
            from ac_voucher_lines l where l.ledger_id = ${acLedger.id})`,
        })
        .from(acLedger)
        .innerJoin(acGroup, eq(acGroup.id, acLedger.groupId))
        .where(
          or(
            inArray(acLedger.groupId, [...inBook]),
            inArray(
              acLedger.id,
              linked.map((l) => l.ledgerId),
            ),
          ),
        )
        .orderBy(asc(acLedger.code));
      // A balance is company-wide, so a user limited to some branches is not shown it.
      return {
        rows:
          scope === null
            ? rows
            : rows.map((r) => ({ ...r, balanceMinor: null })),
      };
    });
  }

  /** Opening, money in, money out and closing for each day the ledger moved. */
  async daily(tenant: TenantContext, q: DailyBookQueryDto) {
    const scope = await this.access.scope(tenant);
    const branch = branchCondition(acVoucher.branchId, q.branchId, scope);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const net = sql`${acVoucherLine.debitMinor} - ${acVoucherLine.creditMinor}`;
      const of = (when: SQL) =>
        and(eq(acVoucherLine.ledgerId, q.ledgerId), when, branch);
      const [before] = await db
        .select({ total: sql<string>`coalesce(sum(${net}), 0)::text` })
        .from(acVoucherLine)
        .innerJoin(acVoucher, eq(acVoucher.id, acVoucherLine.voucherId))
        .where(of(lt(acVoucher.voucherDate, q.from)));
      const days = await db
        .select({
          date: sql<string>`${acVoucher.voucherDate}::text`,
          received: sql<string>`sum(${acVoucherLine.debitMinor})::text`,
          paid: sql<string>`sum(${acVoucherLine.creditMinor})::text`,
        })
        .from(acVoucherLine)
        .innerJoin(acVoucher, eq(acVoucher.id, acVoucherLine.voucherId))
        .where(
          of(
            and(
              gte(acVoucher.voucherDate, q.from),
              lte(acVoucher.voucherDate, q.to),
            )!,
          ),
        )
        .groupBy(acVoucher.voucherDate)
        .orderBy(asc(acVoucher.voucherDate));
      const rows = dailyBalances(
        BigInt(before.total),
        days.map((d) => ({
          date: d.date,
          received: BigInt(d.received),
          paid: BigInt(d.paid),
        })),
      );
      return {
        rows: rows.map((r) => ({
          date: r.date,
          openingMinor: r.opening.toString(),
          receivedMinor: r.received.toString(),
          paidMinor: r.paid.toString(),
          closingMinor: r.closing.toString(),
        })),
      };
    });
  }
}
