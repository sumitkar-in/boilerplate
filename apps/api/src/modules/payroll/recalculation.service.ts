import { Injectable } from '@nestjs/common';
import { and, asc, eq, gte, inArray } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { prPayslip, prRun } from './entities/payroll';
import { NothingToCorrect, RunsService } from './runs.service';

/** After a back-dated change: corrects the approved months it reaches, oldest first, one draft at a time. */
@Injectable()
export class RecalculationService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly runs: RunsService,
  ) {}

  /**
   * Prepares a correction for the oldest month from `from` that differs. Later months wait for it to be approved,
   * because their tax depends on what was paid before them.
   */
  async next(tenant: TenantContext, from: string, employeeIds: string[]) {
    const months = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ month: prRun.month })
        .from(prRun)
        .where(
          and(
            eq(prRun.kind, 'regular'),
            inArray(prRun.status, ['approved', 'locked']),
            gte(prRun.month, from.slice(0, 7)),
          ),
        )
        .orderBy(asc(prRun.month)),
    );
    for (const [i, { month }] of months.entries()) {
      try {
        const run = await this.runs.prepare(tenant, {
          month,
          supplementary: true,
          employeeIds: [
            ...new Set([
              ...employeeIds,
              ...(await this.drafted(tenant, month)),
            ]),
          ],
        });
        return {
          month,
          runId: run.id,
          laterMonths: months.slice(i + 1).map((m) => m.month),
        };
      } catch (e) {
        if (!(e instanceof NothingToCorrect)) throw e;
      }
    }
    throw new NothingToCorrect();
  }

  /** Who is already in the month's correction draft: preparing again must not drop them. */
  private async drafted(tenant: TenantContext, month: string) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ employeeId: prPayslip.employeeId })
        .from(prPayslip)
        .innerJoin(prRun, eq(prRun.id, prPayslip.runId))
        .where(
          and(
            eq(prRun.month, month),
            eq(prRun.kind, 'supplementary'),
            eq(prRun.status, 'draft'),
          ),
        ),
    );
    return rows.map((r) => r.employeeId);
  }
}
