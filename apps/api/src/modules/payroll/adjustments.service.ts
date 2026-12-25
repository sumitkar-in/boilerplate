import { Injectable } from '@nestjs/common';
import { and, asc, eq, isNull } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { currency } from '../../core/money';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import type { CreateAdjustmentDto } from './dto/payroll.dto';
import { prAdjustment } from './entities/payroll';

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
  ) {}

  async list(tenant: TenantContext, month?: string) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(prAdjustment)
        .where(month ? eq(prAdjustment.month, month) : undefined)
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

  /** Not yet applied adjustments of a month. */
  pending(db: NodePgDatabase, month: string) {
    return db
      .select()
      .from(prAdjustment)
      .where(
        and(eq(prAdjustment.month, month), isNull(prAdjustment.appliedRunId)),
      );
  }
}
