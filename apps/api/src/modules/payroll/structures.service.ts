import { BadRequestException, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, inArray, lte } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { currency } from '../../core/money';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import type { AssignDto, CreateStructureDto } from './dto/payroll.dto';
import {
  prAssignment,
  prAssignmentValue,
  prComponent,
  prStructure,
  prStructureLine,
} from './entities/payroll';

const out = <T extends Record<string, unknown>>(row: T) =>
  Object.fromEntries(
    Object.entries(row).map(([k, v]) => [
      k,
      typeof v === 'bigint' ? v.toString() : v,
    ]),
  );

@Injectable()
export class StructuresService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly employees: EmployeesService,
  ) {}

  list(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const structures = await db
        .select()
        .from(prStructure)
        .orderBy(asc(prStructure.code));
      const lines = await db.select().from(prStructureLine);
      return structures.map((s) => ({
        ...s,
        componentIds: lines
          .filter((l) => l.structureId === s.id)
          .map((l) => l.componentId),
      }));
    });
  }

  create(tenant: TenantContext, dto: CreateStructureDto) {
    return this.tenantDb.withTenantDb(tenant, (conn) =>
      conn.transaction(async (db) => {
        if (dto.componentIds.length) {
          const found = await db
            .select({ id: prComponent.id })
            .from(prComponent)
            .where(inArray(prComponent.id, dto.componentIds));
          if (found.length !== new Set(dto.componentIds).size)
            throw new BadRequestException(
              'A component in the structure does not exist',
            );
        }
        const [s] = await db
          .insert(prStructure)
          .values({ code: dto.code, name: dto.name })
          .returning();
        if (dto.componentIds.length)
          await db.insert(prStructureLine).values(
            [...new Set(dto.componentIds)].map((componentId) => ({
              structureId: s.id,
              componentId,
            })),
          );
        return { ...s, componentIds: dto.componentIds };
      }),
    );
  }

  /** Every revision of one employee's pay, newest first. */
  history(tenant: TenantContext, employeeId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const rows = await db
        .select()
        .from(prAssignment)
        .where(eq(prAssignment.employeeId, employeeId))
        .orderBy(desc(prAssignment.effectiveFrom));
      if (!rows.length) return [];
      const values = await db
        .select()
        .from(prAssignmentValue)
        .where(
          inArray(
            prAssignmentValue.assignmentId,
            rows.map((r) => r.id),
          ),
        );
      return rows.map((r) => ({
        ...out(r),
        values: values
          .filter((v) => v.assignmentId === r.id)
          .map((v) => ({
            componentId: v.componentId,
            amountMinor: v.amountMinor.toString(),
          })),
      }));
    });
  }

  /**
   * Appends a revision. It cannot be dated on or before an earlier revision; the increase is the change in the
   * monthly fixed earnings against the one it follows.
   */
  async assign(tenant: TenantContext, employeeId: string, dto: AssignDto) {
    await this.employees.findOne(tenant, employeeId);
    const cur = currency(dto.currency);
    return this.tenantDb.withTenantDb(tenant, (conn) =>
      conn.transaction(async (db) => {
        const [structure] = await db
          .select()
          .from(prStructure)
          .where(eq(prStructure.id, dto.structureId));
        assertFound(structure, 'Structure');
        const allowed = new Set(
          (
            await db
              .select()
              .from(prStructureLine)
              .where(eq(prStructureLine.structureId, dto.structureId))
          ).map((l) => l.componentId),
        );
        for (const v of dto.values)
          if (!allowed.has(v.componentId))
            throw new BadRequestException(
              'A value is for a component that is not in the structure',
            );
        const comps = await db.select().from(prComponent);
        const earningIds = new Set(
          comps
            .filter((c) => c.kind === 'earning' && c.calc === 'fixed')
            .map((c) => c.id),
        );
        const [prev] = await db
          .select()
          .from(prAssignment)
          .where(eq(prAssignment.employeeId, employeeId))
          .orderBy(desc(prAssignment.effectiveFrom))
          .limit(1);
        if (prev && prev.effectiveFrom >= dto.effectiveFrom)
          throw new BadRequestException(
            `A revision must be dated after ${prev.effectiveFrom}`,
          );
        if (prev && prev.currency !== cur)
          throw new BadRequestException('An employee is paid in one currency');
        const basis = dto.payBasis ?? 'monthly';
        const changed = !!prev && prev.payBasis !== basis;
        // A change of basis would reprice the whole month it falls in.
        if (changed && !dto.effectiveFrom.endsWith('-01'))
          throw new BadRequestException(
            'A change of pay basis starts on the first of a month',
          );
        const sumFixed = (
          rows: Array<{ componentId: string; amountMinor: bigint }>,
        ) =>
          rows
            .filter((r) => earningIds.has(r.componentId))
            .reduce((t, r) => t + r.amountMinor, 0n);
        const prevValues = prev
          ? await db
              .select()
              .from(prAssignmentValue)
              .where(eq(prAssignmentValue.assignmentId, prev.id))
          : [];
        const next = dto.values.map((v) => ({
          componentId: v.componentId,
          amountMinor: BigInt(v.amountMinor),
        }));
        const [row] = await db
          .insert(prAssignment)
          .values({
            employeeId,
            structureId: dto.structureId,
            effectiveFrom: dto.effectiveFrom,
            previousId: prev?.id,
            // A salary and a daily rate are not comparable.
            increaseMinor: changed ? 0n : sumFixed(next) - sumFixed(prevValues),
            currency: cur,
            tdsRegime: dto.tdsRegime,
            payBasis: dto.payBasis,
            ptState: dto.ptState?.toUpperCase(),
            createdBy: tenant.userId,
          })
          .returning();
        if (next.length)
          await db
            .insert(prAssignmentValue)
            .values(
              next.map((v) => ({ ...v, assignmentId: row.id, currency: cur })),
            );
        return out(row);
      }),
    );
  }

  /** The assignment in force on a date, with its component values keyed by component id. */
  async inForce(db: NodePgDatabase, employeeId: string, date: string) {
    const [a] = await db
      .select()
      .from(prAssignment)
      .where(
        and(
          eq(prAssignment.employeeId, employeeId),
          lte(prAssignment.effectiveFrom, date),
        ),
      )
      .orderBy(desc(prAssignment.effectiveFrom))
      .limit(1);
    if (!a) return undefined;
    const values = await db
      .select()
      .from(prAssignmentValue)
      .where(eq(prAssignmentValue.assignmentId, a.id));
    return { assignment: a, values };
  }
}
