import { BadRequestException, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type {
  CreateDesignationDto,
  CreateGradeDto,
  UpdateDesignationDto,
  UpdateGradeDto,
} from './dto/masters.dto';
import { hrDesignation } from './entities/hr-designation';
import { hrGrade } from './entities/hr-grade';

const designationList: ListQueryConfig = {
  fields: { name: hrDesignation.name, createdAt: hrDesignation.createdAt },
  searchFields: ['name'],
  defaultSort: { field: 'name', direction: 'asc' },
};
const gradeList: ListQueryConfig = {
  fields: { name: hrGrade.name, level: hrGrade.level },
  searchFields: ['name'],
  defaultSort: { field: 'level', direction: 'asc' },
};

/** Designations and grades. Entries are deactivated, not deleted, so past profiles keep their meaning. */
@Injectable()
export class MastersService {
  constructor(private readonly tenantDb: TenantDbService) {}

  designations(tenant: TenantContext, query: ListQueryDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(db, hrDesignation, query, designationList),
    );
  }

  grades(tenant: TenantContext, query: ListQueryDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(db, hrGrade, query, gradeList),
    );
  }

  async createDesignation(tenant: TenantContext, dto: CreateDesignationDto) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.insert(hrDesignation).values(dto).returning(),
    );
    return row;
  }

  async createGrade(tenant: TenantContext, dto: CreateGradeDto) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.insert(hrGrade).values(dto).returning(),
    );
    return row;
  }

  async updateDesignation(
    tenant: TenantContext,
    id: string,
    dto: UpdateDesignationDto,
  ) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(hrDesignation)
        .set({ ...dto, updatedAt: new Date() })
        .where(eq(hrDesignation.id, id))
        .returning(),
    );
    return assertFound(row, 'Designation');
  }

  async updateGrade(tenant: TenantContext, id: string, dto: UpdateGradeDto) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(hrGrade)
        .set({ ...dto, updatedAt: new Date() })
        .where(eq(hrGrade.id, id))
        .returning(),
    );
    return assertFound(row, 'Grade');
  }

  /**
   * Checks the chosen entries can be used and returns the profile columns to store. The designation's name is
   * copied so prints and searches keep reading one column.
   */
  async resolve(
    db: NodePgDatabase,
    ids: { designationId?: string | null; gradeId?: string | null },
  ): Promise<{ designation?: string }> {
    if (ids.gradeId) {
      const [grade] = await db
        .select()
        .from(hrGrade)
        .where(eq(hrGrade.id, ids.gradeId));
      if (!grade?.isActive)
        throw new BadRequestException('That grade cannot be used');
    }
    if (!ids.designationId) return {};
    const [row] = await db
      .select()
      .from(hrDesignation)
      .where(eq(hrDesignation.id, ids.designationId));
    if (!row?.isActive)
      throw new BadRequestException('That designation cannot be used');
    return { designation: row.name };
  }
}
