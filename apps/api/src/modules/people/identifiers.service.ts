import { BadRequestException, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, inArray, ne, or } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { BankChangesService, isBankKind } from './bank-changes.service';
import {
  HrRuleError,
  maskIdentifier,
  normaliseIdentifier,
  statusFor,
} from './domain/hr';
import type { PayrollStatusDto, SetIdentifierDto } from './dto/people.dto';
import {
  hrEmploymentHistory,
  hrIdentifier,
  hrPayrollStatus,
  hrProfile,
} from './entities/hr';
import { isSealed, PiiService } from './pii.service';
import { RulesService } from './rules.service';

export type HrWarning = { code: string; message: string };

/** Identifiers (PII, shown masked), the employment history and the payroll-status history. */
@Injectable()
export class IdentifiersService {
  constructor(
    private readonly clock: TenantClock,
    private readonly tenantDb: TenantDbService,
    private readonly rules: RulesService,
    private readonly employees: EmployeesService,
    private readonly pii: PiiService,
    private readonly bank: BankChangesService,
  ) {}

  /** Masked by default; the controller only passes `reveal` for callers with the reveal permission. */
  async list(tenant: TenantContext, employeeId: string, reveal = false) {
    await this.employees.findOne(tenant, employeeId);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const rows = await db
        .select()
        .from(hrIdentifier)
        .where(eq(hrIdentifier.employeeId, employeeId))
        .orderBy(asc(hrIdentifier.kind));
      const out: Array<{ kind: string; value: string; updatedAt: Date }> = [];
      for (const r of rows) {
        const rule = await this.rules.formatFor(
          db,
          r.kind,
          await this.clock.today(tenant),
        );
        const value = this.pii.open(
          { tenantId: tenant.tenantId, employeeId, kind: r.kind },
          r.value,
        );
        out.push({
          kind: r.kind,
          value: reveal ? value : maskIdentifier(value, rule?.visible ?? 4),
          updatedAt: r.updatedAt,
        });
      }
      return out;
    });
  }

  /** One kind of identifier for many employees, in the clear. For statutory files only. */
  async valuesOf(tenant: TenantContext, kind: string, employeeIds: string[]) {
    if (!employeeIds.length) return new Map<string, string>();
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrIdentifier)
        .where(
          and(
            eq(hrIdentifier.kind, kind),
            inArray(hrIdentifier.employeeId, employeeIds),
          ),
        ),
    );
    return new Map(
      rows.map((r) => [
        r.employeeId,
        this.pii.open(
          { tenantId: tenant.tenantId, employeeId: r.employeeId, kind },
          r.value,
        ),
      ]),
    );
  }

  /** Seals a personal number another module keeps about an employee, under the same keys as identifiers. */
  seal(tenant: TenantContext, employeeId: string, kind: string, value: string) {
    return this.pii.seal(
      { tenantId: tenant.tenantId, employeeId, kind },
      value,
    );
  }

  /** Checks and seals a value that is waiting for approval, without storing it as the employee's own. */
  async prepare(
    tenant: TenantContext,
    employeeId: string,
    dto: SetIdentifierDto,
  ) {
    const rule = await this.tenantDb.withTenantDb(tenant, async (db) =>
      this.rules.formatFor(db, dto.kind, await this.clock.today(tenant)),
    );
    if (!rule)
      throw new BadRequestException(`No format is defined for ${dto.kind}`);
    try {
      const value = normaliseIdentifier(dto.value, rule);
      return {
        sealed: this.seal(tenant, employeeId, dto.kind, value),
        masked: maskIdentifier(value, rule.visible),
      };
    } catch (e) {
      if (e instanceof HrRuleError) throw new BadRequestException(e.message);
      throw e;
    }
  }

  open(
    tenant: TenantContext,
    employeeId: string,
    kind: string,
    sealed: string,
  ) {
    return this.pii.open(
      { tenantId: tenant.tenantId, employeeId, kind },
      sealed,
    );
  }

  /** Checks the format, stores the normalised value, and warns (never blocks) when another employee has the same tax id. */
  async set(
    tenant: TenantContext,
    employeeId: string,
    dto: SetIdentifierDto,
    // Self-service entries of bank details wait for a second person, even the first one.
    { holdAlways = false } = {},
  ) {
    await this.employees.findOne(tenant, employeeId);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const rule = await this.rules.formatFor(
          tx,
          dto.kind,
          await this.clock.today(tenant),
        );
        if (!rule)
          throw new BadRequestException(`No format is defined for ${dto.kind}`);
        let value: string;
        try {
          value = normaliseIdentifier(dto.value, rule);
        } catch (e) {
          if (e instanceof HrRuleError)
            throw new BadRequestException(e.message);
          throw e;
        }
        const held = isBankKind(dto.kind)
          ? await this.bank.hold(
              tx,
              tenant,
              employeeId,
              dto.kind,
              value,
              holdAlways,
            )
          : 'write';
        if (held !== 'write')
          return {
            kind: dto.kind,
            value: maskIdentifier(value, rule.visible),
            warnings: [] as HrWarning[],
            pending: held === 'held',
          };
        const stored = {
          value: this.pii.seal(
            { tenantId: tenant.tenantId, employeeId, kind: dto.kind },
            value,
          ),
          valueHash: this.pii.index(tenant.tenantId, dto.kind, value),
        };
        await tx
          .insert(hrIdentifier)
          .values({ employeeId, kind: dto.kind, ...stored })
          .onConflictDoUpdate({
            target: [hrIdentifier.employeeId, hrIdentifier.kind],
            set: { ...stored, updatedAt: new Date() },
          });
        const warnings: HrWarning[] = [];
        if (dto.kind === 'tax_id') {
          const [other] = await tx
            .select({ employeeId: hrIdentifier.employeeId })
            .from(hrIdentifier)
            .where(
              and(
                eq(hrIdentifier.kind, 'tax_id'),
                // The plain match covers rows not yet re-sealed.
                or(
                  eq(hrIdentifier.valueHash, stored.valueHash),
                  eq(hrIdentifier.value, value),
                ),
                ne(hrIdentifier.employeeId, employeeId),
              ),
            )
            .limit(1);
          if (other) {
            warnings.push({
              code: 'HR_DUPLICATE_TAX_ID',
              message: 'Another employee has the same tax id',
            });
            const [earlier] = await tx
              .select()
              .from(hrProfile)
              .where(eq(hrProfile.employeeId, other.employeeId));
            const [mine] = await tx
              .select()
              .from(hrProfile)
              .where(eq(hrProfile.employeeId, employeeId));
            if (earlier?.leavingDate && mine)
              await tx.insert(hrEmploymentHistory).values({
                employeeId,
                event: 'rehire',
                eventDate: mine.joiningDate,
                linkedEmployeeId: other.employeeId,
                createdBy: tenant.userId,
              });
          }
        }
        return {
          kind: dto.kind,
          value: maskIdentifier(value, rule.visible),
          warnings,
          pending: false,
        };
      }),
    );
  }

  /** Seals the values stored before encryption was turned on. Safe to run again. */
  async sealExisting(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const rows = await tx.select().from(hrIdentifier).for('update');
        const plain = rows.filter((r) => !isSealed(r.value));
        for (const r of plain) {
          const scope = {
            tenantId: tenant.tenantId,
            employeeId: r.employeeId,
            kind: r.kind,
          };
          await tx
            .update(hrIdentifier)
            .set({
              value: this.pii.seal(scope, r.value),
              valueHash: this.pii.index(tenant.tenantId, r.kind, r.value),
            })
            .where(eq(hrIdentifier.id, r.id));
        }
        return { sealed: plain.length };
      }),
    );
  }

  history(tenant: TenantContext, employeeId: string) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrEmploymentHistory)
        .where(eq(hrEmploymentHistory.employeeId, employeeId))
        .orderBy(
          desc(hrEmploymentHistory.eventDate),
          desc(hrEmploymentHistory.createdAt),
        ),
    );
  }

  payrollHistory(tenant: TenantContext, employeeId: string) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrPayrollStatus)
        .where(eq(hrPayrollStatus.employeeId, employeeId))
        .orderBy(desc(hrPayrollStatus.effectiveMonth)),
    );
  }

  async setPayrollStatus(
    tenant: TenantContext,
    employeeId: string,
    dto: PayrollStatusDto,
  ) {
    await this.employees.findOne(tenant, employeeId);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .insert(hrPayrollStatus)
        .values({ ...dto, employeeId, createdBy: tenant.userId })
        .returning();
      return row;
    });
  }

  /** What Payroll reads: the status in force for a month, or undefined before any entry. */
  async payrollStatusFor(
    tenant: TenantContext,
    employeeId: string,
    month: string,
  ) {
    const rows = await this.payrollHistory(tenant, employeeId);
    return statusFor(rows, month)?.status;
  }
}
