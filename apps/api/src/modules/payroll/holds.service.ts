import { ConflictException, Injectable } from '@nestjs/common';
import { and, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { prPayslip, prPayslipHold, prRun } from './entities/payroll';

/** Holding one person's pay back after approval, and releasing it to be paid once. */
@Injectable()
export class HoldsService {
  constructor(private readonly tenantDb: TenantDbService) {}

  async hold(
    tenant: TenantContext,
    runId: string,
    employeeId: string,
    reason: string,
  ) {
    const payslipId = await this.payslip(tenant, runId, employeeId);
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(prPayslipHold)
        .values({ payslipId, reason, heldBy: tenant.userId })
        .returning(),
    );
    return row;
  }

  async release(
    tenant: TenantContext,
    runId: string,
    employeeId: string,
    note: string,
  ) {
    const payslipId = await this.payslip(tenant, runId, employeeId);
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(prPayslipHold)
        .set({
          releaseNote: note,
          releasedBy: tenant.userId,
          releasedAt: new Date(),
        })
        .where(
          and(
            eq(prPayslipHold.payslipId, payslipId),
            isNull(prPayslipHold.releasedAt),
          ),
        )
        .returning(),
    );
    if (!row) throw new ConflictException('That pay is not on hold');
    return row;
  }

  /** Puts every released, not yet paid payslip of a run into one batch. Each can only ever be in one. */
  async claimReleased(tenant: TenantContext, runId: string) {
    const batch = randomUUID();
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(prPayslipHold)
        .set({ paymentBatch: batch })
        .where(
          and(
            isNotNull(prPayslipHold.releasedAt),
            isNull(prPayslipHold.paymentBatch),
            inArray(
              prPayslipHold.payslipId,
              db
                .select({ id: prPayslip.id })
                .from(prPayslip)
                .where(eq(prPayslip.runId, runId)),
            ),
          ),
        )
        .returning({ id: prPayslipHold.payslipId }),
    );
    if (!rows.length)
      throw new ConflictException('No released pay is waiting to be paid');
    return batch;
  }

  /** The holds on a run's payslips, keyed by payslip. */
  async of(tenant: TenantContext, runId: string) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ hold: prPayslipHold })
        .from(prPayslipHold)
        .innerJoin(prPayslip, eq(prPayslip.id, prPayslipHold.payslipId))
        .where(eq(prPayslip.runId, runId)),
    );
    return new Map(rows.map((r) => [r.hold.payslipId, r.hold]));
  }

  private async payslip(
    tenant: TenantContext,
    runId: string,
    employeeId: string,
  ) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ id: prPayslip.id, status: prRun.status })
        .from(prPayslip)
        .innerJoin(prRun, eq(prRun.id, prPayslip.runId))
        .where(and(eq(prRun.id, runId), eq(prPayslip.employeeId, employeeId))),
    );
    const found = assertFound(row, 'Payslip');
    // A draft is replaced whenever it is prepared again, so a hold on it would be lost.
    if (found.status === 'draft')
      throw new ConflictException('Approve the run before holding pay');
    return found.id;
  }
}
