import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { and, asc, desc, eq, gte, inArray, lte } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import type { PerquisiteDto } from './dto/perquisite.dto';
import { prPayslip, prRun } from './entities/payroll';
import { prPerquisite } from './entities/perquisite';

@Injectable()
export class PerquisitesService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly employees: EmployeesService,
  ) {}

  async list(tenant: TenantContext) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(prPerquisite)
        .orderBy(desc(prPerquisite.month), asc(prPerquisite.kind)),
    );
    const names = await this.employees.namesOf(
      tenant,
      rows.map((r) => r.employeeId),
    );
    return rows.map((r) => ({
      ...r,
      valueMinor: String(r.valueMinor),
      recoveredMinor: String(r.recoveredMinor),
      employeeName: names.get(r.employeeId) ?? '',
    }));
  }

  async add(tenant: TenantContext, dto: PerquisiteDto) {
    await this.employees.findOne(tenant, dto.employeeId);
    const value = BigInt(dto.valueMinor);
    const recovered = BigInt(dto.recoveredMinor ?? '0');
    if (recovered > value)
      throw new BadRequestException('More is recovered than the benefit');
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(prPerquisite)
        .values({
          ...dto,
          valueMinor: value,
          recoveredMinor: recovered,
          createdBy: tenant.userId,
        })
        .returning({ id: prPerquisite.id }),
    );
    return row;
  }

  /** Once the month has been paid it has been taxed with the benefit: it stays. */
  remove(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [row] = await tx
          .select()
          .from(prPerquisite)
          .where(eq(prPerquisite.id, id))
          .for('update');
        assertFound(row, 'Perquisite');
        const [paid] = await tx
          .select({ id: prPayslip.id })
          .from(prPayslip)
          .innerJoin(prRun, eq(prRun.id, prPayslip.runId))
          .where(
            and(
              eq(prPayslip.employeeId, row.employeeId),
              eq(prRun.month, row.month),
              inArray(prRun.status, ['approved', 'locked']),
            ),
          )
          .limit(1);
        if (paid)
          throw new ConflictException(
            'That month has been paid with it: it cannot be removed',
          );
        await tx.delete(prPerquisite).where(eq(prPerquisite.id, id));
        return { ok: true };
      }),
    );
  }

  /** The taxed value for one person and month. */
  async taxable(db: NodePgDatabase, employeeId: string, month: string) {
    const rows = await this.between(db, employeeId, month, month);
    return rows.reduce((t, r) => t + r.valueMinor - r.recoveredMinor, 0n);
  }

  between(db: NodePgDatabase, employeeId: string, from: string, to: string) {
    return db
      .select()
      .from(prPerquisite)
      .where(
        and(
          eq(prPerquisite.employeeId, employeeId),
          gte(prPerquisite.month, from),
          lte(prPerquisite.month, to),
        ),
      )
      .orderBy(asc(prPerquisite.month), asc(prPerquisite.kind));
  }
}
