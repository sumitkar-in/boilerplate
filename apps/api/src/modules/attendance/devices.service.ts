import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import {
  and,
  asc,
  count,
  eq,
  inArray,
  isNotNull,
  isNull,
  or,
} from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { BranchAccessService } from '../../core/org/branch-access.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { enrolmentFor } from './domain/device-log';
import type { DeviceDto, EnrolmentDto } from './dto/device.dto';
import { hrDevice, hrDeviceEnrolment, hrDeviceRead } from './entities/device';

const ENROLMENT_LIST: ListQueryConfig = {
  fields: {
    deviceUser: hrDeviceEnrolment.deviceUser,
    fromDate: hrDeviceEnrolment.fromDate,
    createdAt: hrDeviceEnrolment.createdAt,
  },
  searchFields: ['deviceUser'],
  defaultSort: { field: 'createdAt', direction: 'desc' },
};

/** The terminals, who their numbers mean, and reads still waiting for a name. Limited users see their branches. */
@Injectable()
export class DevicesService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly branches: BranchAccessService,
    private readonly employees: EmployeesService,
  ) {}

  private async inScope(tenant: TenantContext) {
    const scope = await this.branches.scope(tenant);
    return scope === null ? undefined : inArray(hrDevice.branchId, [...scope]);
  }

  async list(tenant: TenantContext) {
    const where = await this.inScope(tenant);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(hrDevice).where(where).orderBy(asc(hrDevice.name)),
    );
  }

  /** A device the caller may act on, by id or serial number. */
  async find(tenant: TenantContext, key: { id: string } | { serial: string }) {
    const by =
      'id' in key ? eq(hrDevice.id, key.id) : eq(hrDevice.serial, key.serial);
    const scoped = await this.inScope(tenant);
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(hrDevice).where(and(by, scoped)).limit(1),
    );
    return assertFound(row, 'Device');
  }

  async create(tenant: TenantContext, dto: DeviceDto) {
    await this.branches.assertCanPost(tenant, dto.branchId);
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.insert(hrDevice).values(dto).returning(),
    );
    return row;
  }

  async update(tenant: TenantContext, id: string, dto: DeviceDto) {
    await this.find(tenant, { id });
    await this.branches.assertCanPost(tenant, dto.branchId);
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(hrDevice)
        .set({ ...dto, branchId: dto.branchId ?? null })
        .where(eq(hrDevice.id, id))
        .returning(),
    );
    return row;
  }

  async enrolments(tenant: TenantContext, q: ListQueryDto) {
    const visible = await this.employees.visibleIds(tenant);
    const only =
      visible === null ? [] : [inArray(hrDeviceEnrolment.employeeId, visible)];
    const page = await this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(db, hrDeviceEnrolment, q, ENROLMENT_LIST, only),
    );
    const names = await this.employees.namesOf(
      tenant,
      page.rows.flatMap((r) => (r.employeeId ? [r.employeeId] : [])),
    );
    return {
      ...page,
      rows: page.rows.map((r) => ({
        ...r,
        employeeName: names.get(r.employeeId ?? '') ?? null,
      })),
    };
  }

  async enrol(tenant: TenantContext, dto: EnrolmentDto) {
    if (dto.employeeId && !dto.consentedOn)
      throw new BadRequestException(
        'Record when the person agreed to the device',
      );
    if (dto.deviceId) await this.find(tenant, { id: dto.deviceId });
    else if ((await this.branches.scope(tenant)) !== null)
      throw new ConflictException('Choose a device in your branch');
    if (dto.employeeId) {
      await this.employees.assertVisible(tenant, dto.employeeId);
      await this.employees.findOne(tenant, dto.employeeId);
    }
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(hrDeviceEnrolment)
        .values({ ...dto, createdBy: tenant.userId })
        .returning(),
    );
    return row;
  }

  /** A wrong enrolment can go until reads have been punched under it; after that, a new one takes over. */
  async removeEnrolment(tenant: TenantContext, id: string) {
    const all = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(hrDeviceEnrolment),
    );
    const found = assertFound(
      all.find((e) => e.id === id),
      'Enrolment',
    );
    if (found.deviceId) await this.find(tenant, { id: found.deviceId });
    else if ((await this.branches.scope(tenant)) !== null)
      throw new ConflictException('This enrolment covers every device');
    if (found.employeeId)
      await this.employees.assertVisible(tenant, found.employeeId);
    const applied = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrDeviceRead)
        .where(
          and(
            eq(hrDeviceRead.deviceUser, found.deviceUser),
            isNotNull(hrDeviceRead.appliedAt),
          ),
        ),
    );
    if (
      applied.some(
        (r) =>
          enrolmentFor(all, r.deviceId, r.deviceUser, r.localDate)?.id === id,
      )
    )
      throw new ConflictException(
        'Punches were added under this enrolment; add a new one instead',
      );
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.delete(hrDeviceEnrolment).where(eq(hrDeviceEnrolment.id, id)),
    );
    return { removed: true };
  }

  /** Numbers read but matching nobody, with how often. */
  async waiting(tenant: TenantContext) {
    const scoped = await this.inScope(tenant);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          deviceId: hrDevice.id,
          deviceName: hrDevice.name,
          deviceUser: hrDeviceRead.deviceUser,
          reads: count(),
        })
        .from(hrDeviceRead)
        .innerJoin(hrDevice, eq(hrDevice.id, hrDeviceRead.deviceId))
        .where(and(isNull(hrDeviceRead.appliedAt), or(scoped)))
        .groupBy(hrDevice.id, hrDevice.name, hrDeviceRead.deviceUser)
        .orderBy(asc(hrDevice.name), asc(hrDeviceRead.deviceUser))
        .limit(500),
    );
  }
}
