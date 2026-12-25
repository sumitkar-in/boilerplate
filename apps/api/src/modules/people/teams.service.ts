import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import type {
  CreateTeamDto,
  TeamMemberDto,
  UpdateTeamDto,
} from './dto/team.dto';
import { hrTeam, hrTeamMember } from './entities/hr-team';

const teamList: ListQueryConfig = {
  fields: { name: hrTeam.name, createdAt: hrTeam.createdAt },
  searchFields: ['name'],
  defaultSort: { field: 'name', direction: 'asc' },
};

/** Teams and who is in them. Leading a team gives no approval or access rights. */
@Injectable()
export class TeamsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly employees: EmployeesService,
  ) {}

  async list(tenant: TenantContext, query: ListQueryDto) {
    const page = await this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(db, hrTeam, query, teamList),
    );
    const names = await this.employees.namesOf(
      tenant,
      page.rows.flatMap((r) => r.leadEmployeeId ?? []),
    );
    return {
      ...page,
      rows: page.rows.map((r) => ({
        ...r,
        leadName: (r.leadEmployeeId && names.get(r.leadEmployeeId)) || null,
      })),
    };
  }

  async create(tenant: TenantContext, dto: CreateTeamDto) {
    if (dto.leadEmployeeId)
      await this.employees.findOne(tenant, dto.leadEmployeeId);
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.insert(hrTeam).values(dto).returning(),
    );
    return row;
  }

  async update(tenant: TenantContext, id: string, dto: UpdateTeamDto) {
    if (dto.leadEmployeeId)
      await this.employees.findOne(tenant, dto.leadEmployeeId);
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(hrTeam)
        .set({ ...dto, updatedAt: new Date() })
        .where(eq(hrTeam.id, id))
        .returning(),
    );
    return assertFound(row, 'Team');
  }

  /** Current and past members; `only` limits them to the employees a caller may see. */
  async members(
    tenant: TenantContext,
    teamId: string,
    only: string[] | null = null,
  ) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrTeamMember)
        .where(
          and(
            eq(hrTeamMember.teamId, teamId),
            only ? inArray(hrTeamMember.employeeId, only) : undefined,
          ),
        )
        .orderBy(asc(hrTeamMember.fromDate)),
    );
    const names = await this.employees.namesOf(
      tenant,
      rows.map((r) => r.employeeId),
    );
    return rows.map((r) => ({ ...r, name: names.get(r.employeeId) ?? '' }));
  }

  async addMember(tenant: TenantContext, teamId: string, dto: TeamMemberDto) {
    await this.employees.findOne(tenant, dto.employeeId);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [team] = await db
        .select()
        .from(hrTeam)
        .where(eq(hrTeam.id, teamId));
      assertFound(team, 'Team');
      if (!team.isActive) throw new ConflictException('This team is retired');
      // The unique index on open memberships refuses a second one.
      const [row] = await db
        .insert(hrTeamMember)
        .values({ ...dto, teamId })
        .returning();
      return row;
    });
  }

  async endMember(
    tenant: TenantContext,
    teamId: string,
    id: string,
    toDate: string,
    only: string[] | null = null,
  ) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const where = and(
        eq(hrTeamMember.id, id),
        eq(hrTeamMember.teamId, teamId),
      );
      const [current] = await db.select().from(hrTeamMember).where(where);
      assertFound(current, 'Member');
      // Outside the caller's branches it does not exist for them.
      if (only && !only.includes(current.employeeId))
        throw new NotFoundException('Member not found');
      if (current.toDate) throw new ConflictException('Already ended');
      if (toDate < current.fromDate)
        throw new BadRequestException('Membership cannot end before it began');
      const [row] = await db
        .update(hrTeamMember)
        .set({ toDate })
        .where(where)
        .returning();
      return row;
    });
  }
}
