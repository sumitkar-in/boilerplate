import { BadRequestException, Injectable } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import type {
  ExperienceDto,
  NoteDto,
  QualificationDto,
} from './dto/background.dto';
import {
  hrExperience,
  hrNote,
  hrQualification,
} from './entities/hr-background';

/** Education, earlier jobs and HR's own notes about an employee. */
@Injectable()
export class BackgroundService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly employees: EmployeesService,
  ) {}

  /** Notes are not part of this: they have their own permission. */
  async get(tenant: TenantContext, employeeId: string) {
    await this.employees.findOne(tenant, employeeId);
    return this.tenantDb.withTenantDb(tenant, async (db) => ({
      qualifications: await db
        .select()
        .from(hrQualification)
        .where(eq(hrQualification.employeeId, employeeId))
        .orderBy(desc(hrQualification.completedYear)),
      experience: await db
        .select()
        .from(hrExperience)
        .where(eq(hrExperience.employeeId, employeeId))
        .orderBy(desc(hrExperience.fromDate)),
    }));
  }

  async addQualification(
    tenant: TenantContext,
    employeeId: string,
    dto: QualificationDto,
  ) {
    await this.employees.findOne(tenant, employeeId);
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(hrQualification)
        .values({ ...dto, employeeId })
        .returning(),
    );
    return row;
  }

  async addExperience(
    tenant: TenantContext,
    employeeId: string,
    dto: ExperienceDto,
  ) {
    await this.employees.findOne(tenant, employeeId);
    if (dto.toDate && dto.toDate < dto.fromDate)
      throw new BadRequestException('A job cannot end before it began');
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(hrExperience)
        .values({ ...dto, employeeId })
        .returning(),
    );
    return row;
  }

  async notes(tenant: TenantContext, employeeId: string) {
    await this.employees.findOne(tenant, employeeId);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrNote)
        .where(eq(hrNote.employeeId, employeeId))
        .orderBy(desc(hrNote.createdAt)),
    );
  }

  async addNote(tenant: TenantContext, employeeId: string, dto: NoteDto) {
    await this.employees.findOne(tenant, employeeId);
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(hrNote)
        .values({ ...dto, employeeId, createdBy: tenant.userId })
        .returning(),
    );
    return row;
  }

  async remove(
    tenant: TenantContext,
    kind: 'qualification' | 'experience' | 'note',
    employeeId: string,
    id: string,
  ) {
    const table = {
      qualification: hrQualification,
      experience: hrExperience,
      note: hrNote,
    }[kind];
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .delete(table)
        .where(and(eq(table.id, id), eq(table.employeeId, employeeId)))
        .returning({ id: table.id }),
    );
    assertFound(row, 'Record');
    return { ok: true };
  }
}
