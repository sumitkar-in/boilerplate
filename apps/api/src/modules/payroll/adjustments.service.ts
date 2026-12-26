import { LeaveAccrualService } from '../leave';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { Injectable } from '@nestjs/common';
import { and, asc, eq, isNotNull, isNull, lte, or } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { currency } from '../../core/money';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import type { CreateAdjustmentDto } from './dto/payroll.dto';
import { prAdjustment, prEncashmentPayment } from './entities/payroll';

const out = <T extends Record<string, unknown>>(row: T) =>
  Object.fromEntries(
    Object.entries(row).map(([k, v]) => [
      k,
      typeof v === 'bigint' ? v.toString() : v,
    ]),
  );

/** Arrears (back pay) and recoveries (a loan or advance instalment) waiting to be applied in a month's run. */
@Injectable()
export class AdjustmentsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly employees: EmployeesService,
    private readonly accrual: LeaveAccrualService,
  ) {}

  async list(tenant: TenantContext, month?: string) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(prAdjustment)
        .where(
          and(
            isNull(prAdjustment.cancelledAt),
            month ? eq(prAdjustment.month, month) : undefined,
          ),
        )
        .orderBy(asc(prAdjustment.createdAt)),
    );
    return rows.map((r) => out(r));
  }

  async create(tenant: TenantContext, dto: CreateAdjustmentDto) {
    await this.employees.findOne(tenant, dto.employeeId);
    const row = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [r] = await db
        .insert(prAdjustment)
        .values({
          ...dto,
          amountMinor: BigInt(dto.amountMinor),
          currency: currency(dto.currency),
          // A repayment of the person's own spending and a recovery are not income.
          taxable: ['reimbursement', 'recovery'].includes(dto.kind)
            ? false
            : (dto.taxable ?? true),
          createdBy: tenant.userId,
        })
        .returning();
      return r;
    });
    return out(row);
  }

  /** For adjustments a decision produces: inside its transaction, and at most once per source. */
  async createIn(
    tx: NodePgDatabase,
    values: typeof prAdjustment.$inferInsert & {
      source: string;
      sourceId: string;
    },
  ) {
    const rows = await tx
      .insert(prAdjustment)
      .values(values)
      .onConflictDoNothing()
      .returning({ id: prAdjustment.id });
    return rows.length > 0;
  }

  /** Everything of one person's not yet in a run, whichever month it was entered for. */
  pendingFor(db: NodePgDatabase, employeeId: string) {
    return db
      .select()
      .from(prAdjustment)
      .where(
        and(
          eq(prAdjustment.employeeId, employeeId),
          isNull(prAdjustment.appliedRunId),
          isNull(prAdjustment.cancelledAt),
        ),
      );
  }

  /**
   * Not yet applied adjustments of a month. Generated ones (a claim, an instalment) also carry forward,
   * so one raised for a month that was already approved is not left behind.
   */
  pending(db: NodePgDatabase, month: string) {
    return db
      .select()
      .from(prAdjustment)
      .where(
        and(
          or(
            eq(prAdjustment.month, month),
            and(isNotNull(prAdjustment.source), lte(prAdjustment.month, month)),
          ),
          isNull(prAdjustment.appliedRunId),
          isNull(prAdjustment.cancelledAt),
        ),
      );
  }

  /** Marks an encashment as paid outside payroll, so no run pays it. */
  async settleEncashment(
    tenant: TenantContext,
    leaveEntryId: string,
    note: string,
  ) {
    const all = await this.accrual.encashments(tenant, '9999-12-30');
    const entry = assertFound(
      all.find((e) => e.id === leaveEntryId),
      'Encashment',
    );
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.insert(prEncashmentPayment).values({
        leaveEntryId,
        employeeId: entry.employeeId,
        units: entry.units,
        note,
        createdBy: tenant.userId,
      }),
    );
    return { ok: true };
  }
}
