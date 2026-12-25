import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { ACCOUNTING_FEATURE_KEY, LOAN_EVENTS } from '@boilerplate/contracts';
import { and, asc, eq, gt, inArray, isNull, lte } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { boundedKey } from '../../core/common/idempotency-key';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { EventsService } from '../../core/events';
import { currency } from '../../core/money';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AccountingSettingsService, PostingService } from '../accounting';
import {
  LoanRuleError,
  accrueOverSegments,
  buildSchedule,
  penaltyFor,
  reamortise,
  type AmortisationMethod,
  type DayCount,
  type ScheduleLine,
} from './domain/loans';
import {
  accrualLines,
  accruedUsed,
  disbursalLines,
  repaymentLines,
  type LoanLedgers,
  type PostingLine,
} from './domain/postings';
import type {
  AccrueDto,
  IdempotentDto,
  PrepayDto,
  RepayDto,
} from './dto/loans.dto';
import { lnAccount } from './entities/account';
import { lnEvent } from './entities/event';
import { lnProduct } from './entities/product';
import { lnRateRevision } from './entities/rate-revision';
import { lnScheduleLine } from './entities/schedule-line';
import { LoansSettingsService } from './loans-settings.service';

type Account = typeof lnAccount.$inferSelect;
type Product = typeof lnProduct.$inferSelect;

const asRule = <T>(fn: () => T): T => {
  try {
    return fn();
  } catch (e) {
    if (e instanceof LoanRuleError) throw new BadRequestException(e.message);
    throw e;
  }
};

/** Disbursal, repayment, prepayment and accrual: every one posts to Accounting in the same transaction. */
@Injectable()
export class LifecycleService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly posting: PostingService,
    private readonly accounting: AccountingSettingsService,
    private readonly access: BranchAccessService,
    private readonly settings: LoansSettingsService,
    private readonly events: EventsService,
  ) {}

  private assertAccounting(tenant: TenantContext) {
    if (!tenant.enabledFeatures.has(ACCOUNTING_FEATURE_KEY))
      throw new ConflictException('Loans post to Accounting: turn it on first');
  }

  private ledgers(p: Product): LoanLedgers {
    if (
      !p.principalLedgerId ||
      !p.interestLedgerId ||
      !p.accruedLedgerId ||
      !p.settlementLedgerId
    )
      throw new ConflictException(
        'Set the four ledgers of the product before posting',
      );
    return {
      principal: p.principalLedgerId,
      interest: p.interestLedgerId,
      accrued: p.accruedLedgerId,
      settlement: p.settlementLedgerId,
    };
  }

  private async load(tx: NodePgDatabase, id: string) {
    const [account] = await tx
      .select()
      .from(lnAccount)
      .where(eq(lnAccount.id, id))
      .for('update');
    assertFound(account, 'Account');
    const [product] = await tx
      .select()
      .from(lnProduct)
      .where(eq(lnProduct.id, account.productId));
    return { account, product };
  }

  private async post(
    tx: NodePgDatabase,
    tenant: TenantContext,
    a: Account,
    p: Product,
    date: string,
    narration: string,
    key: string,
    lines: PostingLine[],
  ) {
    const result = await this.posting.postWithin(tx, {
      voucherTypeId: await this.accounting.journalVoucherTypeId(tx),
      voucherDate: date,
      currency: a.currency,
      narration,
      branchId: a.branchId ?? undefined,
      source: { type: 'loans.event', id: a.id },
      idempotencyKey: boundedKey(`loans:${key}`),
      actorId: tenant.userId,
      lines,
    });
    void p;
    return result.voucher.id;
  }

  /**
   * Whether a repayment made with this client key was already recorded. A caller whose own follow-up write failed
   * after the repayment committed uses it to finish instead of repaying again, which a closed account or a
   * cleared instalment would refuse.
   */
  async repaymentRecorded(
    tenant: TenantContext,
    accountId: string,
    idempotencyKey: string,
    action: 'repay' | 'prepay' = 'repay',
  ) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ id: lnEvent.id })
        .from(lnEvent)
        .where(
          and(
            eq(lnEvent.accountId, accountId),
            eq(
              lnEvent.idempotencyKey,
              boundedKey(`${action}:${idempotencyKey}`),
            ),
          ),
        )
        .limit(1),
    );
    return rows.length > 0;
  }

  private async record(
    tx: NodePgDatabase,
    tenant: TenantContext,
    a: Account,
    e: Partial<typeof lnEvent.$inferInsert> & {
      type: string;
      eventDate: string;
      idempotencyKey: string;
    },
  ) {
    await tx.insert(lnEvent).values({
      accountId: a.id,
      currency: a.currency,
      createdBy: tenant.userId,
      ...e,
    });
  }

  /** Schedules the account, posts the money out or in, and makes it active. */
  async disburse(tenant: TenantContext, id: string, dto: IdempotentDto) {
    this.assertAccounting(tenant);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const { account, product } = await this.load(tx, id);
        if (account.status !== 'draft')
          throw new ConflictException('This account is already disbursed');
        if (dto.date < account.startDate)
          throw new BadRequestException('Disburse on or after the start date');
        await this.access.assertCanPost(tenant, account.branchId);
        const ledgers = this.ledgers(product);
        const { roundingMode } = await this.settings.read(tx);
        const schedule = asRule(() =>
          buildSchedule(
            {
              method: product.method as AmortisationMethod,
              principalMinor: account.principalMinor,
              currency: currency(account.currency),
              rateBp: account.rateBp,
              termMonths: account.termMonths,
              startDate: account.startDate,
            },
            roundingMode,
          ),
        );
        const voucherId = await this.post(
          tx,
          tenant,
          account,
          product,
          dto.date,
          `Disbursal of ${account.accountNo}`,
          boundedKey(`disburse:${dto.idempotencyKey}`),
          disbursalLines(product.kind, ledgers, account.principalMinor),
        );
        await tx.insert(lnScheduleLine).values(
          schedule.map((l) => ({
            accountId: id,
            seq: l.seq,
            dueDate: l.dueDate,
            principalMinor: l.principalMinor,
            interestMinor: l.interestMinor,
            balanceMinor: l.balanceMinor,
          })),
        );
        await this.record(tx, tenant, account, {
          type: 'disbursal',
          eventDate: dto.date,
          principalMinor: account.principalMinor,
          voucherId,
          idempotencyKey: boundedKey(`disburse:${dto.idempotencyKey}`),
        });
        await tx
          .update(lnAccount)
          .set({
            status: 'active',
            outstandingMinor: account.principalMinor,
            accruedThrough: dto.date,
            updatedAt: new Date(),
          })
          .where(eq(lnAccount.id, id));
        await this.events.publish(tx, {
          type: LOAN_EVENTS.disbursed,
          payload: { accountId: id, voucherId },
          actorId: tenant.userId,
        });
        return { voucherId, instalments: schedule.length };
      }),
    );
  }

  /**
   * Applies a payment: overdue penalty first, then each due instalment's interest and principal in order. A payment
   * beyond what is due is refused; that is a prepayment.
   */
  async repay(tenant: TenantContext, id: string, dto: RepayDto) {
    this.assertAccounting(tenant);
    const amount = BigInt(dto.amountMinor);
    if (amount <= 0n) throw new BadRequestException('Pay a positive amount');
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const { account, product } = await this.load(tx, id);
        if (account.status !== 'active')
          throw new ConflictException('Only an active account takes payments');
        await this.access.assertCanPost(tenant, account.branchId);
        const ledgers = this.ledgers(product);
        const { roundingMode, defaultPenaltyBp } = await this.settings.read(tx);
        const penaltyBp = account.penaltyBp ?? defaultPenaltyBp;
        const due = await tx
          .select()
          .from(lnScheduleLine)
          .where(
            and(
              eq(lnScheduleLine.accountId, id),
              isNull(lnScheduleLine.supersededAt),
              lte(lnScheduleLine.dueDate, dto.date),
            ),
          )
          .orderBy(asc(lnScheduleLine.seq));
        const open = due.filter(
          (l) =>
            l.paidPrincipalMinor < l.principalMinor ||
            l.paidInterestMinor < l.interestMinor,
        );
        const cur = currency(account.currency);
        // Penalty is charged per instalment on what is still overdue, from the day it was last charged through, and
        // kept on the instalment: a later payment on the same day finds it already assessed and charges nothing new.
        const penaltyRows = due.map((l) => {
          const overdue =
            l.principalMinor -
            l.paidPrincipalMinor +
            (l.interestMinor - l.paidInterestMinor);
          const since =
            l.penaltyThrough && l.penaltyThrough > l.dueDate
              ? l.penaltyThrough
              : l.dueDate;
          const fresh =
            overdue > 0n
              ? penaltyFor(
                  overdue,
                  cur,
                  penaltyBp,
                  since,
                  dto.date,
                  product.dayCount as DayCount,
                  roundingMode,
                )
              : 0n;
          const assessed = l.penaltyAssessedMinor + fresh;
          return {
            l,
            fresh,
            assessed,
            owed: assessed - l.penaltyPaidMinor,
            through: dto.date > since && overdue > 0n ? dto.date : since,
          };
        });
        const penaltyDue = penaltyRows.reduce((sum, r) => sum + r.owed, 0n);
        let left = amount;
        const penalty = penaltyDue < left ? penaltyDue : left;
        left -= penalty;
        let penaltyLeft = penalty;
        for (const r of penaltyRows) {
          const pay = r.owed < penaltyLeft ? r.owed : penaltyLeft;
          penaltyLeft -= pay;
          if (r.fresh === 0n && pay === 0n) continue;
          await tx
            .update(lnScheduleLine)
            .set({
              penaltyAssessedMinor: r.assessed,
              penaltyPaidMinor: r.l.penaltyPaidMinor + pay,
              penaltyThrough: r.through,
            })
            .where(eq(lnScheduleLine.id, r.l.id));
        }
        let interest = 0n;
        let principal = 0n;
        for (const l of open) {
          if (left === 0n) break;
          const i = l.interestMinor - l.paidInterestMinor;
          const payI = i < left ? i : left;
          left -= payI;
          const pr = l.principalMinor - l.paidPrincipalMinor;
          const payP = pr < left ? pr : left;
          left -= payP;
          interest += payI;
          principal += payP;
          await tx
            .update(lnScheduleLine)
            .set({
              paidInterestMinor: l.paidInterestMinor + payI,
              paidPrincipalMinor: l.paidPrincipalMinor + payP,
            })
            .where(eq(lnScheduleLine.id, l.id));
        }
        if (left > 0n)
          throw new ConflictException(
            'That is more than is due: record the extra as a prepayment',
          );
        const lines = repaymentLines(product.kind, ledgers, {
          principal,
          interest,
          penalty,
          accruedBefore: account.accruedMinor,
        });
        const voucherId = await this.post(
          tx,
          tenant,
          account,
          product,
          dto.date,
          `Repayment of ${account.accountNo}`,
          boundedKey(`repay:${dto.idempotencyKey}`),
          lines,
        );
        await this.record(tx, tenant, account, {
          type: 'repayment',
          eventDate: dto.date,
          principalMinor: principal,
          interestMinor: interest,
          penaltyMinor: penalty,
          voucherId,
          idempotencyKey: boundedKey(`repay:${dto.idempotencyKey}`),
        });
        const outstanding = account.outstandingMinor - principal;
        await this.settle(tx, tenant, account, {
          outstanding,
          accrued:
            account.accruedMinor - accruedUsed(interest, account.accruedMinor),
          date: dto.date,
        });
        await this.events.publish(tx, {
          type: LOAN_EVENTS.repaid,
          payload: { accountId: id, voucherId },
          actorId: tenant.userId,
        });
        return {
          voucherId,
          principalMinor: principal.toString(),
          interestMinor: interest.toString(),
          penaltyMinor: penalty.toString(),
          outstandingMinor: outstanding.toString(),
        };
      }),
    );
  }

  /** Updates the balances and closes the account once nothing is owed. */
  private async settle(
    tx: NodePgDatabase,
    tenant: TenantContext,
    a: Account,
    s: { outstanding: bigint; accrued: bigint; date: string },
  ) {
    const closing = s.outstanding === 0n && s.accrued === 0n;
    await tx
      .update(lnAccount)
      .set({
        outstandingMinor: s.outstanding,
        accruedMinor: s.accrued,
        status: closing ? 'closed' : a.status,
        updatedAt: new Date(),
      })
      .where(eq(lnAccount.id, a.id));
    if (closing)
      await this.record(tx, tenant, a, {
        type: 'closure',
        eventDate: s.date,
        idempotencyKey: `close:${a.id}`,
      });
  }

  /** Pays principal ahead of the schedule; the unpaid instalments are rebuilt on the smaller balance. */
  async prepay(tenant: TenantContext, id: string, dto: PrepayDto) {
    this.assertAccounting(tenant);
    const amount = BigInt(dto.amountMinor);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const { account, product } = await this.load(tx, id);
        if (account.status !== 'active')
          throw new ConflictException('Only an active account takes payments');
        await this.access.assertCanPost(tenant, account.branchId);
        const ledgers = this.ledgers(product);
        const { roundingMode } = await this.settings.read(tx);
        const live = await tx
          .select()
          .from(lnScheduleLine)
          .where(
            and(
              eq(lnScheduleLine.accountId, id),
              isNull(lnScheduleLine.supersededAt),
            ),
          )
          .orderBy(asc(lnScheduleLine.seq));
        const paid = live.filter(
          (l) =>
            l.paidPrincipalMinor >= l.principalMinor &&
            l.paidInterestMinor >= l.interestMinor,
        );
        const afterSeq = paid.length ? paid[paid.length - 1].seq : 0;
        if (
          live.some(
            (l) =>
              l.seq > afterSeq &&
              (l.paidPrincipalMinor > 0n || l.paidInterestMinor > 0n),
          )
        )
          throw new ConflictException(
            'Finish the part-paid instalment before prepaying',
          );
        const asLines: ScheduleLine[] = live.map((l) => ({
          seq: l.seq,
          dueDate: l.dueDate,
          principalMinor: l.principalMinor,
          interestMinor: l.interestMinor,
          balanceMinor: l.balanceMinor,
        }));
        const rebuilt = asRule(() =>
          reamortise(
            asLines,
            afterSeq,
            amount,
            {
              method: product.method as AmortisationMethod,
              currency: currency(account.currency),
              rateBp: account.rateBp,
            },
            roundingMode,
          ),
        );
        const voucherId = await this.post(
          tx,
          tenant,
          account,
          product,
          dto.date,
          `Prepayment of ${account.accountNo}`,
          boundedKey(`prepay:${dto.idempotencyKey}`),
          repaymentLines(product.kind, ledgers, {
            principal: amount,
            interest: 0n,
            penalty: 0n,
            accruedBefore: 0n,
          }),
        );
        await tx
          .update(lnScheduleLine)
          .set({ supersededAt: new Date() })
          .where(
            and(
              eq(lnScheduleLine.accountId, id),
              isNull(lnScheduleLine.supersededAt),
            ),
          );
        const fresh = rebuilt.filter((l) => l.seq > afterSeq);
        const keptRows = live.filter((l) => l.seq <= afterSeq);
        const scheduleRows = [
          ...keptRows.map((l) => ({
            accountId: id,
            seq: l.seq,
            dueDate: l.dueDate,
            principalMinor: l.principalMinor,
            interestMinor: l.interestMinor,
            balanceMinor: l.balanceMinor,
            paidPrincipalMinor: l.paidPrincipalMinor,
            paidInterestMinor: l.paidInterestMinor,
            penaltyAssessedMinor: l.penaltyAssessedMinor,
            penaltyPaidMinor: l.penaltyPaidMinor,
            penaltyThrough: l.penaltyThrough,
          })),
          ...fresh.map((l) => ({
            accountId: id,
            seq: l.seq,
            dueDate: l.dueDate,
            principalMinor: l.principalMinor,
            interestMinor: l.interestMinor,
            balanceMinor: l.balanceMinor,
          })),
        ];
        // A full payoff before the first instalment leaves no rows; the driver rejects an empty insert.
        if (scheduleRows.length > 0)
          await tx.insert(lnScheduleLine).values(scheduleRows);
        await this.record(tx, tenant, account, {
          type: 'prepayment',
          eventDate: dto.date,
          principalMinor: amount,
          voucherId,
          idempotencyKey: boundedKey(`prepay:${dto.idempotencyKey}`),
        });
        const outstanding = account.outstandingMinor - amount;
        await this.settle(tx, tenant, account, {
          outstanding,
          accrued: account.accruedMinor,
          date: dto.date,
        });
        return { voucherId, outstandingMinor: outstanding.toString() };
      }),
    );
  }

  /** Accrues interest on every active account through `periodEnd`, one journal per account. */
  async accrue(tenant: TenantContext, dto: AccrueDto) {
    this.assertAccounting(tenant);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const { roundingMode } = await this.settings.read(tx);
        // Lock every active account in a fixed order, so two runs cannot read the same interval and post it twice.
        // A run that waited sees the other's `accruedThrough` when its lock is granted.
        const accounts = await tx
          .select()
          .from(lnAccount)
          .where(eq(lnAccount.status, 'active'))
          .orderBy(asc(lnAccount.id))
          .for('update');
        let total = 0n;
        let count = 0;
        for (const a of accounts) {
          const from = a.accruedThrough ?? a.startDate;
          if (dto.periodEnd <= from) continue;
          const [product] = await tx
            .select()
            .from(lnProduct)
            .where(eq(lnProduct.id, a.productId));
          const revisions = await tx
            .select()
            .from(lnRateRevision)
            .where(
              and(
                eq(lnRateRevision.accountId, a.id),
                lte(lnRateRevision.effectiveFrom, dto.periodEnd),
              ),
            );
          // Principal changes after the period's start: the balance on its first day is today's balance with
          // those changes undone, and each one splits the period.
          const moved = await tx
            .select()
            .from(lnEvent)
            .where(
              and(
                eq(lnEvent.accountId, a.id),
                gt(lnEvent.eventDate, from),
                inArray(lnEvent.type, ['repayment', 'prepayment', 'disbursal']),
              ),
            );
          const balanceSteps = moved.map((e) => ({
            date: e.eventDate,
            deltaMinor:
              e.type === 'disbursal' ? e.principalMinor : -e.principalMinor,
          }));
          const opening =
            a.outstandingMinor -
            balanceSteps.reduce((sum, b) => sum + b.deltaMinor, 0n);
          const amount = accrueOverSegments({
            openingMinor: opening,
            baseRateBp: a.rateBp,
            rateSteps: revisions.map((r) => ({
              from: r.effectiveFrom,
              rateBp: r.rateBp,
            })),
            balanceSteps,
            from,
            to: dto.periodEnd,
            basis: product.dayCount as DayCount,
            currency: currency(a.currency),
            mode: roundingMode,
          });
          if (amount > 0n) {
            await this.access.assertCanPost(tenant, a.branchId);
            const voucherId = await this.post(
              tx,
              tenant,
              a,
              product,
              dto.periodEnd,
              `Interest on ${a.accountNo} through ${dto.periodEnd}`,
              boundedKey(`accrue:${dto.idempotencyKey}:${a.id}`),
              accrualLines(product.kind, this.ledgers(product), amount),
            );
            await this.record(tx, tenant, a, {
              type: 'accrual',
              eventDate: dto.periodEnd,
              interestMinor: amount,
              voucherId,
              idempotencyKey: boundedKey(
                `accrue:${dto.idempotencyKey}:${a.id}`,
              ),
            });
            total += amount;
            count++;
          }
          await tx
            .update(lnAccount)
            .set({
              accruedMinor: a.accruedMinor + amount,
              accruedThrough: dto.periodEnd,
              updatedAt: new Date(),
            })
            .where(eq(lnAccount.id, a.id));
        }
        return { accounts: count, totalMinor: total.toString() };
      }),
    );
  }
}
