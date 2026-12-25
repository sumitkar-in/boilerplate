import { ConflictException, Injectable } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { RosterService } from '../people';
import {
  prPaymentBatch,
  prPaymentItem,
  prPayslip,
  prPayslipHold,
  prRun,
} from './entities/payroll';

/** Who has been put into which bank file. A payslip goes into one batch, once. */
@Injectable()
export class PaymentsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly roster: RosterService,
  ) {}

  /** Puts everyone who is owed, not on hold and not already in a file into a new batch. */
  async claim(tenant: TenantContext, runId: string) {
    const first = await this.tenantDb.withTenantDb(tenant, (db) =>
      this.due(db, runId),
    );
    // Bank details live in People, on its own connection, so they are checked before the run is locked.
    await this.bankRows(tenant, first.due);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await tx
          .select({ id: prRun.id })
          .from(prRun)
          .where(eq(prRun.id, runId))
          .for('update');
        const { due } = await this.due(tx, runId);
        const checked = new Set(first.due.map((p) => p.id));
        if (due.some((p) => !checked.has(p.id)))
          throw new ConflictException('Holds changed; try again');
        const [batch] = await tx
          .insert(prPaymentBatch)
          .values({ runId, createdBy: tenant.userId })
          .returning();
        await tx
          .insert(prPaymentItem)
          .values(due.map((p) => ({ payslipId: p.id, batchId: batch.id })));
        return batch.id;
      }),
    );
  }

  /** The lines of one batch's file, the same every time it is built. */
  async rows(tenant: TenantContext, runId: string, batchId: string) {
    const { run, slips } = await this.tenantDb.withTenantDb(
      tenant,
      async (db) => {
        const [row] = await db.select().from(prRun).where(eq(prRun.id, runId));
        const found = await db
          .select({ slip: prPayslip, batch: prPaymentItem.batchId })
          .from(prPaymentItem)
          .innerJoin(prPayslip, eq(prPayslip.id, prPaymentItem.payslipId))
          .where(eq(prPaymentItem.batchId, batchId));
        return {
          run: assertFound(row, 'Run'),
          slips: found.map((f) => f.slip).filter((s) => s.runId === runId),
        };
      },
    );
    assertFound(slips[0], 'Payment batch');
    return {
      month: run.month,
      currency: run.currency,
      rows: await this.bankRows(tenant, slips),
    };
  }

  /** The batches of a run, oldest first, with who is in each. */
  async batches(tenant: TenantContext, runId: string) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ batch: prPaymentBatch, employeeId: prPayslip.employeeId })
        .from(prPaymentBatch)
        .innerJoin(prPaymentItem, eq(prPaymentItem.batchId, prPaymentBatch.id))
        .innerJoin(prPayslip, eq(prPayslip.id, prPaymentItem.payslipId))
        .where(eq(prPaymentBatch.runId, runId))
        .orderBy(asc(prPaymentBatch.createdAt)),
    );
    const byId = new Map<
      string,
      { id: string; createdAt: Date; employeeIds: string[] }
    >();
    for (const { batch, employeeId } of rows) {
      const entry = byId.get(batch.id) ?? {
        id: batch.id,
        createdAt: batch.createdAt,
        employeeIds: [],
      };
      entry.employeeIds.push(employeeId);
      byId.set(batch.id, entry);
    }
    return [...byId.values()];
  }

  private async due(db: NodePgDatabase, runId: string) {
    const [run] = await db.select().from(prRun).where(eq(prRun.id, runId));
    if (assertFound(run, 'Run').status === 'draft')
      throw new ConflictException('Approve the run before paying it');
    const rows = await db
      .select({
        slip: prPayslip,
        hold: prPayslipHold,
        item: prPaymentItem.payslipId,
      })
      .from(prPayslip)
      .leftJoin(prPayslipHold, eq(prPayslipHold.payslipId, prPayslip.id))
      .leftJoin(prPaymentItem, eq(prPaymentItem.payslipId, prPayslip.id))
      .where(eq(prPayslip.runId, runId));
    const due = rows
      .filter(
        (r) =>
          r.slip.netMinor > 0n &&
          !r.item &&
          (!r.hold || r.hold.releasedAt !== null),
      )
      .map((r) => r.slip);
    if (!due.length)
      throw new ConflictException(
        'Nothing is left to pay; an earlier file can be built again',
      );
    return { due };
  }

  private async bankRows(
    tenant: TenantContext,
    slips: Array<typeof prPayslip.$inferSelect>,
  ) {
    const ids = slips.map((p) => p.employeeId);
    const bank = await this.roster.bankDetails(tenant, ids);
    const missing = slips.filter((p) => {
      const b = bank.get(p.employeeId);
      return !b?.account || !b.code;
    });
    if (missing.length)
      throw new ConflictException(
        `No bank details for: ${missing.map((p) => p.employeeCode || p.employeeName).join(', ')}`,
      );
    return slips.map((p) => ({
      code: p.employeeCode,
      name: p.employeeName,
      account: bank.get(p.employeeId)!.account!,
      bankCode: bank.get(p.employeeId)!.code!,
      netMinor: String(p.netMinor),
    }));
  }
}
