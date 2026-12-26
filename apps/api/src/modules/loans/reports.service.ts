import { ConflictException, Injectable } from '@nestjs/common';
import { and, count, eq, isNull, lt, sql, sum } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AccountsService } from './accounts.service';
import { lnAccount } from './entities/account';
import { lnProduct } from './entities/product';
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
          kind: lnProduct.kind,
          status: lnAccount.status,
          currency: lnAccount.currency,
          loans: count(),
          principalMinor: sum(lnAccount.principalMinor),
          outstandingMinor: sum(lnAccount.outstandingMinor),
        })
        .from(lnAccount)
        .innerJoin(lnProduct, eq(lnProduct.id, lnAccount.productId))
        .groupBy(lnProduct.kind, lnAccount.status, lnAccount.currency)
        .orderBy(lnProduct.kind, lnAccount.status, lnAccount.currency);
      const overdue = await db
        .select({
          kind: lnProduct.kind,
          currency: lnAccount.currency,
          amountMinor: sql<string>`sum(${lnScheduleLine.principalMinor} - ${lnScheduleLine.paidPrincipalMinor} + ${lnScheduleLine.interestMinor} - ${lnScheduleLine.paidInterestMinor})`,
        })
        .from(lnScheduleLine)
        .innerJoin(lnAccount, eq(lnAccount.id, lnScheduleLine.accountId))
        .innerJoin(lnProduct, eq(lnProduct.id, lnAccount.productId))
        .where(
          and(
            eq(lnAccount.status, 'active'),
            isNull(lnScheduleLine.supersededAt),
            lt(lnScheduleLine.dueDate, today),
          ),
        )
        .groupBy(lnProduct.kind, lnAccount.currency);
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
      productId: string;
      rateBp: number;
    };
    if (mustBeClosed) {
      if (account.status !== 'closed')
        throw new ConflictException('This loan is not closed yet');
      // A letter is the lender's to issue.
      const [product] = await this.tenantDb.withTenantDb(tenant, (db) =>
        db
          .select({ kind: lnProduct.kind })
          .from(lnProduct)
          .where(eq(lnProduct.id, account.productId)),
      );
      if (product.kind !== 'loan_given')
        throw new ConflictException('The lender issues this letter');
    }
    const events = await this.accounts.events(tenant, id);
    return {
      ...account,
      party: account.partyRef,
      asOn: await this.clock.today(tenant),
      events: events as unknown as LoanPrint['events'],
    };
  }
}
