import { ConflictException, Injectable } from '@nestjs/common';
import { and, count, eq, isNull, lt, sql, sum } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AccountsService } from './accounts.service';
import { lnAccount } from './entities/account';
import { lnScheduleLine } from './entities/schedule-line';
import type { LoanPrint } from './loan.print';

/** What the loans add up to, and what goes on a loan's papers. */
@Injectable()
export class LoanReportsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly accounts: AccountsService,
    private readonly clock: TenantClock,
  ) {}

  /** Loans by status and currency, and what is past its due date on the open ones. */
  async summary(tenant: TenantContext) {
    const today = await this.clock.today(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const totals = await db
        .select({
          status: lnAccount.status,
          currency: lnAccount.currency,
          loans: count(),
          principalMinor: sum(lnAccount.principalMinor),
          outstandingMinor: sum(lnAccount.outstandingMinor),
        })
        .from(lnAccount)
        .groupBy(lnAccount.status, lnAccount.currency)
        .orderBy(lnAccount.status, lnAccount.currency);
      const overdue = await db
        .select({
          currency: lnAccount.currency,
          amountMinor: sql<string>`sum(${lnScheduleLine.principalMinor} - ${lnScheduleLine.paidPrincipalMinor} + ${lnScheduleLine.interestMinor} - ${lnScheduleLine.paidInterestMinor})`,
        })
        .from(lnScheduleLine)
        .innerJoin(lnAccount, eq(lnAccount.id, lnScheduleLine.accountId))
        .where(
          and(
            eq(lnAccount.status, 'active'),
            isNull(lnScheduleLine.supersededAt),
            lt(lnScheduleLine.dueDate, today),
          ),
        )
        .groupBy(lnAccount.currency);
      return {
        totals: totals.map((t) => ({
          ...t,
          // A draft has lent nothing yet.
          principalMinor: t.principalMinor ?? '0',
          outstandingMinor: t.outstandingMinor ?? '0',
        })),
        overdue: overdue.filter((o) => BigInt(o.amountMinor) > 0n),
      };
    });
  }

  async print(
    tenant: TenantContext,
    id: string,
    mustBeClosed = false,
  ): Promise<LoanPrint> {
    const account = (await this.accounts.findOne(tenant, id)) as Record<
      string,
      unknown
    > as unknown as Record<keyof LoanPrint, string> & {
      partyRef: string;
      rateBp: number;
    };
    if (mustBeClosed && account.status !== 'closed')
      throw new ConflictException('This loan is not closed yet');
    const events = await this.accounts.events(tenant, id);
    return {
      ...account,
      party: account.partyRef,
      asOn: await this.clock.today(tenant),
      events: events as unknown as LoanPrint['events'],
    };
  }
}
