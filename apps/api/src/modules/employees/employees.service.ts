import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { eq, inArray, sql, and, asc, ilike } from 'drizzle-orm';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { UsersService } from '../../core/users/users.service';
import { MembershipsService } from '../../core/tenants/memberships.service';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { canAssignManagers } from './manager-rights';
import { DepartmentsService } from '../departments/departments.service';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { QueryEmployeesDto } from './dto/query-employees.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import { EmployeeCustomFieldsService } from './employee-custom-fields.service';
import { employee } from './entities/employee';
import { employeeManagerHistory } from './entities/employee-manager-history';

const listConfig: ListQueryConfig = {
  fields: {
    name: employee.name,
    phone: employee.phone,
    email: employee.email,
    departmentId: employee.departmentId,
    managerId: employee.managerId,
    createdAt: employee.createdAt,
  },
  searchFields: ['name', 'phone', 'email'],
  customFieldsColumn: employee.customFields,
  defaultSort: { field: 'createdAt', direction: 'desc' },
};

export type ReportingListener = (tenant: TenantContext) => Promise<unknown>;

export type PlacementChanges = Record<string, { from: unknown; to: unknown }>;
export type PlacementWriter = (
  tx: NodePgDatabase,
  employeeId: string,
  changes: PlacementChanges,
) => Promise<void>;
/** Called before the write starts, so it may look things up; returns nothing when it has no interest. */
export type PlacementListener = (
  tenant: TenantContext,
) => Promise<PlacementWriter | null>;
type Placement = { departmentId?: string | null; managerId?: string | null };

/** The employees a caller is limited to, or null for all. */
export type VisibilityRule = (
  tenant: TenantContext,
) => Promise<string[] | null>;

export type DeletionGuard = (
  tenant: TenantContext,
  employeeId: string,
) => Promise<string | null>;

function placementDiff(before: Placement, after: Placement): PlacementChanges {
  const changes: PlacementChanges = {};
  for (const key of ['departmentId', 'managerId'] as const)
    if (before[key] !== after[key])
      changes[key] = { from: before[key], to: after[key] };
  return changes;
}

@Injectable()
export class EmployeesService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly departmentsService: DepartmentsService,
    private readonly customFieldsService: EmployeeCustomFieldsService,
    private readonly usersService: UsersService,
    private readonly membershipsService: MembershipsService,
  ) {}

  private readonly visibilityRules: VisibilityRule[] = [];

  restrictVisibility(rule: VisibilityRule) {
    this.visibilityRules.push(rule);
  }

  /** For screens only: jobs and other modules' calculations always cover everyone. */
  async visibleIds(tenant: TenantContext): Promise<string[] | null> {
    let ids: string[] | null = null;
    for (const rule of this.visibilityRules) {
      const allowed = await rule(tenant);
      if (allowed === null) continue;
      const set = new Set(allowed);
      ids = ids === null ? allowed : ids.filter((id) => set.has(id));
    }
    return ids;
  }

  async assertVisible(tenant: TenantContext, id: string) {
    const ids = await this.visibleIds(tenant);
    if (ids && !ids.includes(id))
      throw new NotFoundException('Employee not found');
  }

  findAll(
    tenant: TenantContext,
    query: QueryEmployeesDto,
    only: string[] | null = null,
  ) {
    const extra = query.departmentId
      ? [eq(employee.departmentId, query.departmentId)]
      : [];
    if (only) extra.push(inArray(employee.id, only));
    return this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(db, employee, query, listConfig, extra),
    );
  }

  /** Names of many employees in one query, keyed by id; an id that does not exist is simply absent. */
  /** Every employee id, for jobs and reports that cover the whole company. */
  async allIds(tenant: Pick<TenantContext, 'schemaName'>) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select({ id: employee.id }).from(employee),
    );
    return rows.map((r) => r.id);
  }

  /** Everyone with who they report to, for the organisation views. */
  reportingLines(tenant: Pick<TenantContext, 'schemaName'>) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          id: employee.id,
          name: employee.name,
          managerId: employee.managerId,
          departmentId: employee.departmentId,
        })
        .from(employee)
        .orderBy(asc(employee.name), asc(employee.id)),
    );
  }

  /** Name and department by id, for reports that group by department. */
  async placementsOf(
    tenant: Pick<TenantContext, 'schemaName'>,
    ids: readonly string[],
  ) {
    if (!ids.length)
      return new Map<string, { name: string; departmentId: string | null }>();
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          id: employee.id,
          name: employee.name,
          departmentId: employee.departmentId,
        })
        .from(employee)
        .where(inArray(employee.id, [...ids])),
    );
    return new Map(rows.map((r) => [r.id, r]));
  }

  /** Employees by name or department, in name order. Lists in other modules page over these. */
  matching(
    tenant: Pick<TenantContext, 'schemaName'>,
    filter: { ids?: string[]; search?: string; departmentId?: string },
  ) {
    if (filter.ids && !filter.ids.length) return Promise.resolve([]);
    const term = filter.search?.replace(/[\\%_]/g, '\\$&');
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          id: employee.id,
          name: employee.name,
          departmentId: employee.departmentId,
        })
        .from(employee)
        .where(
          and(
            filter.ids ? inArray(employee.id, filter.ids) : undefined,
            term ? ilike(employee.name, `%${term}%`) : undefined,
            filter.departmentId
              ? eq(employee.departmentId, filter.departmentId)
              : undefined,
          ),
        )
        .orderBy(asc(employee.name), asc(employee.id)),
    );
  }

  async namesOf(tenant: TenantContext, ids: readonly string[]) {
    if (ids.length === 0) return new Map<string, string>();
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ id: employee.id, name: employee.name })
        .from(employee)
        .where(inArray(employee.id, [...ids])),
    );
    return new Map(rows.map((r) => [r.id, r.name]));
  }

  /** A list page with each row's employee name beside its id. */
  async named<T extends { employeeId: string }, P extends { rows: T[] }>(
    tenant: TenantContext,
    page: P,
  ) {
    const names = await this.namesOf(
      tenant,
      page.rows.map((r) => r.employeeId),
    );
    return {
      ...page,
      rows: page.rows.map((r) => ({
        ...r,
        employeeName: names.get(r.employeeId) ?? '',
      })),
    };
  }

  async findOne(tenant: TenantContext, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(employee).where(eq(employee.id, id)).limit(1),
    );
    return assertFound(row, 'Employee');
  }

  async create(tenant: TenantContext, dto: CreateEmployeeDto) {
    const values = {
      ...dto,
      customFields: await this.sanitizeCustomFields(
        tenant,
        dto.customFields ?? {},
      ),
    };
    await this.assertDepartmentExists(tenant, dto.departmentId);
    this.assertMayAssignManager(tenant, null, dto.managerId);
    await this.assertManagerExists(tenant, dto.managerId);
    const row = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [newRow] = await db.insert(employee).values(values).returning();
      if (values.managerId) {
        await db.insert(employeeManagerHistory).values({
          employeeId: newRow.id,
          oldManagerId: null,
          newManagerId: values.managerId,
        });
      }
      return newRow;
    });

    // Auto-provision a system user for the employee
    try {
      // No password and only an invited membership: nobody can sign in to this tenant as them
      // until they accept an invite and choose a password themselves.
      const user =
        (await this.usersService.findByEmail(dto.email)) ??
        (await this.usersService.create({
          email: dto.email,
          fullName: dto.name,
        }));

      // An existing membership is left alone: provisioning must never change somebody's role.
      if (
        !(await this.membershipsService.getMembership(tenant.tenantId, user.id))
      ) {
        await this.membershipsService.createMembership({
          tenantId: tenant.tenantId,
          userId: user.id,
          role: 'member',
          status: 'invited',
        });
      }
    } catch (err) {
      // If user creation fails, we still return the employee row
      // We log it but do not fail the employee creation request entirely
      console.error('Failed to auto-provision user for employee:', err);
    }

    return row;
  }

  async update(tenant: TenantContext, id: string, dto: UpdateEmployeeDto) {
    await this.assertDepartmentExists(tenant, dto.departmentId);
    await this.assertManagerExists(tenant, dto.managerId, id);
    const { customFields, ...columns } = dto;
    const patch: Record<string, unknown> = {
      ...columns,
      // The database sets createdAt, so it sets this too: its clock need not agree with ours.
      updatedAt: sql`now()`,
    };
    if (customFields !== undefined) {
      const clean = await this.sanitizeCustomFields(tenant, customFields);
      // Merge (jsonb ||) rather than replace so a single inline cell edit
      // doesn't wipe the row's other custom values.
      patch.customFields = sql`${employee.customFields} || ${JSON.stringify(clean)}::jsonb`;
    }
    const record = await this.placementRecorder(tenant);
    const row = await this.tenantDb.withTenantDb(tenant, (conn) =>
      conn.transaction(async (db) => {
        const [current] = await db
          .select({
            managerId: employee.managerId,
            departmentId: employee.departmentId,
          })
          .from(employee)
          .where(eq(employee.id, id))
          .limit(1);

        this.assertMayAssignManager(
          tenant,
          current?.managerId ?? null,
          dto.managerId,
        );

        const [updatedRow] = await db
          .update(employee)
          .set(patch)
          .where(eq(employee.id, id))
          .returning();

        const oldManagerId = current?.managerId ?? null;
        const newManagerId =
          dto.managerId === undefined ? oldManagerId : (dto.managerId ?? null);
        if (oldManagerId !== newManagerId) {
          await db.insert(employeeManagerHistory).values({
            employeeId: id,
            oldManagerId,
            newManagerId,
          });
        }
        if (current && updatedRow) await record(db, id, current, updatedRow);
        return updatedRow;
      }),
    );
    if (dto.managerId !== undefined)
      for (const changed of this.reportingListeners) await changed(tenant);
    return assertFound(row, 'Employee');
  }

  async remove(tenant: TenantContext, id: string) {
    for (const guard of this.deletionGuards) {
      const reason = await guard(tenant, id);
      if (reason) throw new ConflictException(reason);
    }
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .delete(employee)
        .where(eq(employee.id, id))
        .returning({ id: employee.id }),
    );
    assertFound(row, 'Employee');
    return { ok: true };
  }

  /** Checks registered by modules that keep records about an employee; any reason blocks deletion. */
  private readonly deletionGuards: DeletionGuard[] = [];

  registerDeletionGuard(guard: DeletionGuard) {
    this.deletionGuards.push(guard);
  }

  /** Ids of everyone below this employee in the reporting line, direct and indirect. Safe on cycles. */
  async reportIds(tenant: TenantContext, managerId: string) {
    const result = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.execute(sql`
        with recursive line(id) as (
          select id from employees where manager_id = ${managerId}
          union
          select e.id from employees e join line l on e.manager_id = l.id
        )
        select id from line where id <> ${managerId}`),
    );
    return result.rows.map((r) => r.id as string);
  }

  /** Each of those employees' direct manager, or null. */
  async managersOf(tenant: TenantContext, ids: readonly string[]) {
    if (ids.length === 0) return new Map<string, string | null>();
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ id: employee.id, managerId: employee.managerId })
        .from(employee)
        .where(inArray(employee.id, [...ids])),
    );
    return new Map(rows.map((r) => [r.id, r.managerId]));
  }

  /** An employee's department, read through the caller's connection. */
  async departmentOf(db: NodePgDatabase, employeeId: string) {
    const [row] = await db
      .select({ id: employee.departmentId })
      .from(employee)
      .where(eq(employee.id, employeeId));
    return row?.id ?? null;
  }

  /** Everyone above this employee, nearest first. Safe on cycles. Reads through the caller's connection. */
  async managerChain(db: NodePgDatabase, employeeId: string) {
    const result = await db.execute(sql`
      with recursive line(id, depth, seen) as (
        select manager_id, 1, array[id] from employees
         where id = ${employeeId} and manager_id is not null
        union all
        select e.manager_id, l.depth + 1, l.seen || e.id
          from employees e join line l on e.id = l.id
         where e.manager_id is not null and not e.manager_id = any(l.seen || e.id)
      )
      select id from line where id <> ${employeeId} order by depth`);
    return result.rows.map((r) => r.id as string);
  }

  private readonly placementListeners: PlacementListener[] = [];

  /** For whatever writes department or manager: call first, then hand it each row before and after. */
  async placementRecorder(tenant: TenantContext) {
    const writers: PlacementWriter[] = [];
    for (const listener of this.placementListeners) {
      const writer = await listener(tenant);
      if (writer) writers.push(writer);
    }
    return async (
      db: NodePgDatabase,
      employeeId: string,
      before: Placement,
      after: Placement,
    ) => {
      const changes = placementDiff(before, after);
      if (!Object.keys(changes).length) return;
      for (const write of writers) await write(db, employeeId, changes);
    };
  }

  /** Told, inside the same transaction, when a department or manager is edited. */
  onPlacementChange(listener: PlacementListener) {
    this.placementListeners.push(listener);
  }

  /** The checks `update` makes, for a module that will move somebody later through `place`. */
  async assertPlacement(
    tenant: TenantContext,
    employeeId: string,
    placement: Placement,
  ) {
    const current = await this.findOne(tenant, employeeId);
    await this.assertDepartmentExists(tenant, placement.departmentId);
    await this.assertManagerExists(tenant, placement.managerId, employeeId);
    this.assertMayAssignManager(tenant, current.managerId, placement.managerId);
  }

  /** Moves an employee inside the caller's transaction, after `assertPlacement`. Listeners are not told. */
  async place(tx: NodePgDatabase, employeeId: string, placement: Placement) {
    const [current] = await tx
      .select({
        managerId: employee.managerId,
        departmentId: employee.departmentId,
      })
      .from(employee)
      .where(eq(employee.id, employeeId))
      .for('update');
    assertFound(current, 'Employee');
    const patch = Object.fromEntries(
      Object.entries(placement).filter(([, v]) => v !== undefined),
    );
    if (!Object.keys(patch).length) return {};
    const [after] = await tx
      .update(employee)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(employee.id, employeeId))
      .returning();
    if (current.managerId !== after.managerId)
      await tx.insert(employeeManagerHistory).values({
        employeeId,
        oldManagerId: current.managerId,
        newManagerId: after.managerId,
      });
    return placementDiff(current, after);
  }

  async notifyReportingChange(tenant: TenantContext) {
    for (const changed of this.reportingListeners) await changed(tenant);
  }

  private readonly reportingListeners: ReportingListener[] = [];

  /** For modules that keep something derived from who reports to whom. */
  onReportingChange(listener: ReportingListener) {
    this.reportingListeners.push(listener);
  }

  /** Who reports to whom decides who may approve what, so changing it needs member administration rights. */
  private assertMayAssignManager(
    tenant: TenantContext,
    before: string | null,
    after: string | null | undefined,
  ) {
    if (after === undefined || (after ?? null) === before) return;
    if (!canAssignManagers(tenant)) {
      throw new ForbiddenException(
        'Only an administrator can set a reporting manager',
      );
    }
  }

  private async assertDepartmentExists(
    tenant: TenantContext,
    departmentId: string | null | undefined,
  ) {
    if (!departmentId) return;
    try {
      await this.departmentsService.findOne(tenant, departmentId);
    } catch (err) {
      if (err instanceof NotFoundException) {
        throw new BadRequestException('Department not found');
      }
      throw err;
    }
  }

  private async assertManagerExists(
    tenant: TenantContext,
    managerId: string | null | undefined,
    employeeId?: string,
  ) {
    if (!managerId) return;
    if (employeeId && managerId === employeeId) {
      throw new BadRequestException('An employee cannot be their own manager');
    }
    try {
      await this.findOne(tenant, managerId);
    } catch (err) {
      if (err instanceof NotFoundException) {
        throw new BadRequestException('Manager not found');
      }
      throw err;
    }
  }

  /** Keeps only values for defined custom fields, coerced to strings. */
  private async sanitizeCustomFields(
    tenant: TenantContext,
    values: Record<string, string>,
  ): Promise<Record<string, string>> {
    const entries = Object.entries(values);
    if (entries.length === 0) return {};
    const definitions = await this.customFieldsService.findAll(tenant);
    const known = new Set(definitions.map((definition) => definition.fieldKey));
    return Object.fromEntries(
      entries
        .filter(([key]) => known.has(key))
        .map(([key, value]) => [key, value == null ? '' : String(value)]),
    );
  }

  /** Employee names by email, lower case: how another module knows which employee a login is. */
  async namesByEmail(
    tenant: TenantContext,
    emails: string[],
  ): Promise<Map<string, string>> {
    if (emails.length === 0) return new Map();
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ name: employee.name, email: employee.email })
        .from(employee)
        .where(inArray(sql`lower(${employee.email})`, emails)),
    );
    return new Map(rows.map((r) => [r.email.toLowerCase(), r.name]));
  }
}
