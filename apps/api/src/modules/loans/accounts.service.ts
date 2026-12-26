import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import {
  LOAN_KIND_COUNTERPARTIES,
  type LoanCounterpartyType,
  type LoanProductKind,
} from '@boilerplate/contracts';
import { and, asc, desc, eq, inArray, isNull, lte, gt, sql } from 'drizzle-orm';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { currency } from '../../core/money';
import { BranchesService } from '../../core/org';
import { EmployeesService } from '../employees';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { LoanApprovalService } from './approval.service';
import { ineligibility } from './domain/eligibility';
import { LoanRuleError, validateTerms } from './domain/loans';
import type { CreateAccountDto, RateRevisionDto } from './dto/loans.dto';
import { LoansSettingsService } from './loans-settings.service';
import { assessPenalty } from './domain/loans';
import type { DayCount } from './domain/loans';
import { lnAccount } from './entities/account';
import { lnEvent } from './entities/event';
import { lnProduct } from './entities/product';
import { lnRateRevision } from './entities/rate-revision';
import { lnScheduleLine } from './entities/schedule-line';

const listConfig: ListQueryConfig = {
  fields: {
    accountNo: lnAccount.accountNo,
    partyRef: lnAccount.partyRef,
    status: lnAccount.status,
    startDate: lnAccount.startDate,
    createdAt: lnAccount.createdAt,
  },
  searchFields: ['accountNo', 'partyRef'],
  defaultSort: { field: 'createdAt', direction: 'desc' },
};

const out = <T extends Record<string, unknown>>(row: T) =>
  Object.fromEntries(
    Object.entries(row).map(([k, v]) => [
      k,
      typeof v === 'bigint' ? v.toString() : v,
    ]),
  );

@Injectable()
export class AccountsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly branches: BranchesService,
    private readonly employees: EmployeesService,
    private readonly settings: LoansSettingsService,
    private readonly approval: LoanApprovalService,
  ) {}

  async findAll(tenant: TenantContext, query: ListQueryDto) {
    const page = await this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(db, lnAccount, query, listConfig),
    );
    return { ...page, rows: page.rows.map((r) => out(r)) };
  }

  async findOne(tenant: TenantContext, id: string) {
    const row = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [r] = await db.select().from(lnAccount).where(eq(lnAccount.id, id));
      return r;
    });
    return out(assertFound(row, 'Account'));
  }

  /** A new account starts as a draft: nothing is scheduled or posted until it is disbursed. */
  async create(tenant: TenantContext, dto: CreateAccountDto) {
    const principal = BigInt(dto.principalMinor);
    try {
      validateTerms({
        method: 'emi',
        principalMinor: principal,
        currency: currency(dto.currency),
        rateBp: dto.rateBp,
        termMonths: dto.termMonths,
        startDate: dto.startDate,
      });
    } catch (e) {
      if (e instanceof LoanRuleError) throw new BadRequestException(e.message);
      throw e;
    }
    let counterparty: LoanCounterpartyType = dto.counterpartyType ?? 'other';
    if (dto.employeeId) await this.employees.findOne(tenant, dto.employeeId);
    const row = await this.tenantDb.withTenantDb(tenant, async (db) => {
      if (dto.branchId) await this.branches.assertUsable(db, [dto.branchId]);
      const [product] = await db
        .select()
        .from(lnProduct)
        .where(eq(lnProduct.id, dto.productId));
      assertFound(product, 'Product');
      if (!product.isActive)
        throw new ConflictException('This product is retired');
      counterparty = this.checkCounterparty(
        product.kind as LoanProductKind,
        dto,
      );
      return db.transaction(async (tx) => {
        const employeeId = dto.employeeId;
        // Two loans entered together cannot both fit under the number allowed.
        if (employeeId)
          await tx.execute(
            sql`select pg_advisory_xact_lock(hashtext(current_schema() || ':loan:' || ${employeeId}))`,
          );
        const open = employeeId
          ? await tx
              .select({
                status: lnAccount.status,
                approval: lnAccount.approvalStatus,
              })
              .from(lnAccount)
              .where(
                and(
                  eq(lnAccount.employeeId, employeeId),
                  eq(lnAccount.productId, product.id),
                  inArray(lnAccount.status, ['draft', 'active']),
                ),
              )
          : null;
        const refused = ineligibility(product, {
          principalMinor: principal,
          currency: dto.currency,
          open: open && open.filter((a) => a.approval !== 'rejected').length,
        });
        if (refused) throw new BadRequestException(refused);
        const [r] = await tx
          .insert(lnAccount)
          .values({
            ...dto,
            counterpartyType: counterparty,
            principalMinor: principal,
            approvalStatus: product.requiresApproval ? 'pending' : null,
            createdBy: tenant.userId,
          })
          .returning();
        if (product.requiresApproval) await this.approval.submit(tx, tenant, r);
        return r;
      });
    });
    return out(row);
  }

  /** Borrowing is from a bank or the market; lending is to an employee or another party. An employee loan names the employee. */
  private checkCounterparty(
    kind: LoanProductKind,
    dto: CreateAccountDto,
  ): LoanCounterpartyType {
    const type = dto.counterpartyType ?? 'other';
    if (!LOAN_KIND_COUNTERPARTIES[kind].includes(type))
      throw new BadRequestException(
        `A ${kind.replace('_', ' ')} cannot have a ${type} as the other side`,
      );
    if ((type === 'employee') !== Boolean(dto.employeeId))
      throw new BadRequestException(
        type === 'employee'
          ? 'An employee loan needs the employee'
          : 'Only an employee loan takes an employee',
      );
    return type;
  }

  /** Open loans given to one employee, for Payroll to recover from salary. */
  async openForEmployee(tenant: TenantContext, employeeId: string) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(lnAccount)
        .where(
          and(
            eq(lnAccount.employeeId, employeeId),
            eq(lnAccount.status, 'active'),
          ),
        ),
    );
    return rows.map((r) => out(r));
  }

  /**
   * What employees owe on active loans given to them, as of a date: the unpaid part of every instalment due by then.
   * Payroll recovers this from salary. Penalties are not included; the repayment settles them first. One query for
   * the accounts and one for their instalments, however many employees are asked about.
   */
  async dueForEmployees(
    tenant: TenantContext,
    employeeIds: readonly string[],
    onOrBefore: string,
  ) {
    const out = new Map<
      string,
      Array<{
        accountId: string;
        accountNo: string;
        currency: string;
        dueMinor: bigint;
      }>
    >();
    if (employeeIds.length === 0) return out;
    await this.tenantDb.withTenantDb(tenant, async (db) => {
      const accounts = await db
        .select()
        .from(lnAccount)
        .where(
          and(
            inArray(lnAccount.employeeId, [...employeeIds]),
            eq(lnAccount.status, 'active'),
          ),
        )
        .orderBy(asc(lnAccount.startDate));
      if (!accounts.length) return;
      const lines = await db
        .select()
        .from(lnScheduleLine)
        .where(
          and(
            inArray(
              lnScheduleLine.accountId,
              accounts.map((a) => a.id),
            ),
            isNull(lnScheduleLine.supersededAt),
            lte(lnScheduleLine.dueDate, onOrBefore),
          ),
        );
      for (const a of accounts) {
        const dueMinor = lines
          .filter((l) => l.accountId === a.id)
          .reduce(
            (t, l) =>
              t +
              (l.principalMinor - l.paidPrincipalMinor) +
              (l.interestMinor - l.paidInterestMinor),
            0n,
          );
        if (dueMinor <= 0n || !a.employeeId) continue;
        out.set(a.employeeId, [
          ...(out.get(a.employeeId) ?? []),
          {
            accountId: a.id,
            accountNo: a.accountNo,
            currency: a.currency,
            dueMinor,
          },
        ]);
      }
    });
    return out;
  }

  /**
   * Everything an employee still owes on their active loans: what is due by a date, and the principal that is not
   * due yet. Interest not yet charged is not owed by someone paying off early.
   */
  async payoffForEmployee(
    tenant: TenantContext,
    employeeId: string,
    onOrBefore: string,
  ) {
    const due =
      (await this.dueForEmployees(tenant, [employeeId], onOrBefore)).get(
        employeeId,
      ) ?? [];
    const open = await this.openForEmployee(tenant, employeeId);
    const later = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(lnScheduleLine)
        .where(
          and(
            inArray(
              lnScheduleLine.accountId,
              open.map((a) => String(a.id)),
            ),
            isNull(lnScheduleLine.supersededAt),
            gt(lnScheduleLine.dueDate, onOrBefore),
          ),
        ),
    );
    const penalties = await this.penaltiesOn(tenant, employeeId, onOrBefore);
    return open.map((a) => ({
      accountId: String(a.id),
      accountNo: String(a.accountNo),
      currency: String(a.currency),
      // A repayment settles penalty first, so it has to be part of what is due.
      dueMinor:
        (due.find((d) => d.accountId === a.id)?.dueMinor ?? BigInt(0)) +
        (penalties.get(String(a.id)) ?? BigInt(0)),
      notDueMinor: later
        .filter((l) => l.accountId === a.id)
        .reduce(
          (t, l) => t + (l.principalMinor - l.paidPrincipalMinor),
          BigInt(0),
        ),
    }));
  }

  private async penaltiesOn(
    tenant: TenantContext,
    employeeId: string,
    on: string,
  ) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const { roundingMode, defaultPenaltyBp } = await this.settings.read(db);
      const rows = await db
        .select({
          line: lnScheduleLine,
          account: lnAccount,
          dayCount: lnProduct.dayCount,
        })
        .from(lnScheduleLine)
        .innerJoin(lnAccount, eq(lnAccount.id, lnScheduleLine.accountId))
        .innerJoin(lnProduct, eq(lnProduct.id, lnAccount.productId))
        .where(
          and(
            eq(lnAccount.employeeId, employeeId),
            eq(lnAccount.status, 'active'),
            isNull(lnScheduleLine.supersededAt),
            lte(lnScheduleLine.dueDate, on),
          ),
        );
      const totals = new Map<string, bigint>();
      for (const { line, account, dayCount } of rows) {
        const [assessed] = assessPenalty([line], {
          currency: currency(account.currency),
          penaltyBp: account.penaltyBp ?? defaultPenaltyBp,
          on,
          basis: dayCount as DayCount,
          mode: roundingMode,
        });
        totals.set(
          account.id,
          (totals.get(account.id) ?? BigInt(0)) + assessed.owed,
        );
      }
      return totals;
    });
  }

  async schedule(tenant: TenantContext, id: string) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(lnScheduleLine)
        .where(
          and(
            eq(lnScheduleLine.accountId, id),
            isNull(lnScheduleLine.supersededAt),
          ),
        )
        .orderBy(asc(lnScheduleLine.seq)),
    );
    return rows.map((r) => out(r));
  }

  async events(tenant: TenantContext, id: string) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(lnEvent)
        .where(eq(lnEvent.accountId, id))
        .orderBy(desc(lnEvent.eventDate), desc(lnEvent.createdAt)),
    );
    return rows.map((r) => out(r));
  }

  /** A dated floating-rate change; it applies to interest accrued from that day on. */
  async reviseRate(tenant: TenantContext, id: string, dto: RateRevisionDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [acc] = await db
        .select()
        .from(lnAccount)
        .where(eq(lnAccount.id, id));
      assertFound(acc, 'Account');
      if (acc.status === 'closed')
        throw new ConflictException('A closed account has no rate to revise');
      // What was sent for approval is what gets paid out.
      if (acc.status === 'draft' && acc.approvalStatus)
        throw new ConflictException(
          'The terms of a loan sent for approval cannot change',
        );
      const [row] = await db
        .insert(lnRateRevision)
        .values({
          accountId: id,
          effectiveFrom: dto.effectiveFrom,
          rateBp: dto.rateBp,
          createdBy: tenant.userId,
        })
        .returning();
      return out(row);
    });
  }
}
