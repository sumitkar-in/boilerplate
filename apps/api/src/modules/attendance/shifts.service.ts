import { BadRequestException, Injectable } from '@nestjs/common';
import { asc, desc, eq } from 'drizzle-orm';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { RosterService } from '../people';
import {
  assertSegments,
  resolveAssignment,
  ShiftRuleError,
  type Segment,
} from './domain/shift';
import type { AssignShiftDto, ShiftDto, UpdateShiftDto } from './dto/shift.dto';
import { hrShift, hrShiftAssignment } from './entities/shift';

function checked(segments: Segment[]): Segment[] {
  try {
    assertSegments(segments);
  } catch (e) {
    if (e instanceof ShiftRuleError) throw new BadRequestException(e.message);
    throw e;
  }
  return segments.map(({ start, end }) => ({ start, end }));
}

@Injectable()
export class ShiftsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly employees: EmployeesService,
    private readonly roster: RosterService,
    private readonly clock: TenantClock,
  ) {}

  list(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(hrShift).orderBy(asc(hrShift.name)),
    );
  }

  async add(tenant: TenantContext, dto: ShiftDto) {
    this.assertThresholds(dto);
    const segments = checked(dto.segments);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .insert(hrShift)
        .values({ ...dto, segments })
        .returning();
      return row;
    });
  }

  async update(tenant: TenantContext, id: string, dto: UpdateShiftDto) {
    const segments = dto.segments && checked(dto.segments);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [current] = await db
        .select()
        .from(hrShift)
        .where(eq(hrShift.id, id));
      assertFound(current, 'Shift');
      this.assertThresholds({ ...current, ...dto });
      const [row] = await db
        .update(hrShift)
        .set({ ...dto, segments: segments ?? current.segments })
        .where(eq(hrShift.id, id))
        .returning();
      return row;
    });
  }

  assignments(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrShiftAssignment)
        .orderBy(desc(hrShiftAssignment.fromDate)),
    );
  }

  async assign(tenant: TenantContext, dto: AssignShiftDto) {
    if (dto.toDate && dto.toDate < dto.fromDate)
      throw new BadRequestException('The end is before the start');
    // Read before the query below: a person must exist before being given hours.
    if (dto.targetType === 'employee')
      await this.employees.findOne(tenant, dto.targetId!);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [shift] = await db
        .select()
        .from(hrShift)
        .where(eq(hrShift.id, dto.shiftId));
      if (!shift?.isActive)
        throw new BadRequestException('That shift cannot be used');
      const [row] = await db
        .insert(hrShiftAssignment)
        .values({
          ...dto,
          targetId: dto.targetType === 'default' ? null : dto.targetId,
          createdBy: tenant.userId,
        })
        .returning();
      return row;
    });
  }

  async unassign(tenant: TenantContext, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .delete(hrShiftAssignment)
        .where(eq(hrShiftAssignment.id, id))
        .returning({ id: hrShiftAssignment.id }),
    );
    assertFound(row, 'Shift assignment');
    return { ok: true };
  }

  /** The shift someone works on a date, or null when none is assigned. */
  async shiftFor(tenant: TenantContext, employeeId: string, date?: string) {
    const on = date ?? (await this.clock.today(tenant));
    const person = await this.employees.findOne(tenant, employeeId);
    const branchId = await this.roster.branchOf(tenant, employeeId);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const found = resolveAssignment(
        await db.select().from(hrShiftAssignment),
        { employeeId, departmentId: person.departmentId, branchId },
        on,
      );
      if (!found) return { date: on, shift: null };
      const [shift] = await db
        .select()
        .from(hrShift)
        .where(eq(hrShift.id, found.shiftId));
      return { date: on, shift };
    });
  }

  private assertThresholds(dto: {
    halfDayMinutes: number;
    fullDayMinutes: number;
  }) {
    if (dto.halfDayMinutes > dto.fullDayMinutes)
      throw new BadRequestException('A half day cannot exceed a full day');
  }
}
