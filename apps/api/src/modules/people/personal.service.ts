import { BadRequestException, Injectable } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import type { AddressDto, PersonalDto, RelationDto } from './dto/personal.dto';
import { hrAddress } from './entities/hr-address';
import { hrPersonal } from './entities/hr-personal';
import { hrRelation } from './entities/hr-relation';

/** Personal details, addresses and family or emergency contacts of an employee. */
@Injectable()
export class PersonalService {
  constructor(
    private readonly clock: TenantClock,
    private readonly tenantDb: TenantDbService,
    private readonly employees: EmployeesService,
  ) {}

  async get(tenant: TenantContext, employeeId: string) {
    await this.employees.findOne(tenant, employeeId);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [personal] = await db
        .select()
        .from(hrPersonal)
        .where(eq(hrPersonal.employeeId, employeeId));
      const addresses = await db
        .select()
        .from(hrAddress)
        .where(eq(hrAddress.employeeId, employeeId))
        .orderBy(asc(hrAddress.kind));
      const relations = await db
        .select()
        .from(hrRelation)
        .where(eq(hrRelation.employeeId, employeeId))
        .orderBy(asc(hrRelation.name));
      return { personal: personal ?? null, addresses, relations };
    });
  }

  async setPersonal(
    tenant: TenantContext,
    employeeId: string,
    dto: PersonalDto,
  ) {
    await this.employees.findOne(tenant, employeeId);
    await this.assertPast(tenant, dto.dateOfBirth);
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(hrPersonal)
        .values({ ...dto, employeeId })
        .onConflictDoUpdate({
          target: hrPersonal.employeeId,
          set: { ...dto, updatedAt: new Date() },
        })
        .returning(),
    );
    return row;
  }

  /** One address of each kind; saving a kind again replaces it. */
  async setAddress(tenant: TenantContext, employeeId: string, dto: AddressDto) {
    await this.employees.findOne(tenant, employeeId);
    // Optional lines left out are cleared, not kept from the old address.
    const values = { line2: null, state: null, postalCode: null, ...dto };
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(hrAddress)
        .values({ ...values, employeeId })
        .onConflictDoUpdate({
          target: [hrAddress.employeeId, hrAddress.kind],
          set: { ...values, updatedAt: new Date() },
        })
        .returning(),
    );
    return row;
  }

  async addRelation(
    tenant: TenantContext,
    employeeId: string,
    dto: RelationDto,
  ) {
    await this.employees.findOne(tenant, employeeId);
    await this.assertPast(tenant, dto.dateOfBirth);
    this.assertReachable(dto);
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(hrRelation)
        .values({ ...dto, employeeId })
        .returning(),
    );
    return row;
  }

  async removeRelation(tenant: TenantContext, employeeId: string, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .delete(hrRelation)
        .where(
          and(eq(hrRelation.id, id), eq(hrRelation.employeeId, employeeId)),
        )
        .returning({ id: hrRelation.id }),
    );
    assertFound(row, 'Contact');
    return { ok: true };
  }

  private async assertPast(
    tenant: TenantContext,
    date: string | null | undefined,
  ) {
    if (date && date > (await this.clock.today(tenant)))
      throw new BadRequestException('A date of birth cannot be in the future');
  }

  private assertReachable(dto: RelationDto) {
    if (dto.isEmergencyContact && !dto.phone)
      throw new BadRequestException(
        'An emergency contact needs a phone number',
      );
  }
}
