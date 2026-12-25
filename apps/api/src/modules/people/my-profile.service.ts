import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { BankChangesService, isBankKind } from './bank-changes.service';
import type { MyBankDto } from './dto/my-profile.dto';
import { hrProfile } from './entities/hr';
import { hrDesignation } from './entities/hr-designation';
import { hrGrade } from './entities/hr-grade';
import { IdentifiersService } from './identifiers.service';
import { UserLinksService } from './user-links.service';

/** The caller's own record. Who they are comes from their employee link, never from the request. */
@Injectable()
export class MyProfileService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly links: UserLinksService,
    private readonly employees: EmployeesService,
    private readonly identifiers: IdentifiersService,
    private readonly bank: BankChangesService,
  ) {}

  async id(tenant: TenantContext) {
    return (await this.links.self(tenant)).id;
  }

  /** Only these fields: notes, suspensions and background records stay with HR. */
  async profile(tenant: TenantContext) {
    const me = await this.links.self(tenant);
    const [job] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          employeeCode: hrProfile.employeeCode,
          type: hrProfile.type,
          joiningDate: hrProfile.joiningDate,
          designation: hrDesignation.name,
          grade: hrGrade.name,
        })
        .from(hrProfile)
        .leftJoin(hrDesignation, eq(hrDesignation.id, hrProfile.designationId))
        .leftJoin(hrGrade, eq(hrGrade.id, hrProfile.gradeId))
        .where(eq(hrProfile.employeeId, me.id)),
    );
    // A manager since removed leaves the name blank; it must not take the page down.
    const names = await this.employees.namesOf(
      tenant,
      me.managerId ? [me.managerId] : [],
    );
    return {
      name: me.name,
      email: me.email,
      phone: me.phone,
      managerName: names.get(me.managerId ?? '') ?? null,
      job: job ?? null,
    };
  }

  async changePhone(tenant: TenantContext, phone: string) {
    await this.employees.update(tenant, await this.id(tenant), { phone });
    return { phone };
  }

  /** Stored bank details, masked, and any change still waiting for approval. */
  async bankDetails(tenant: TenantContext) {
    const id = await this.id(tenant);
    const stored = await this.identifiers.list(tenant, id);
    const pending = await this.bank.pending(tenant, id);
    return {
      stored: stored
        .filter((i) => isBankKind(i.kind))
        .map((i) => ({ kind: i.kind, value: i.value })),
      pending: pending?.values ?? [],
    };
  }

  async changeBank(tenant: TenantContext, dto: MyBankDto) {
    return this.identifiers.set(tenant, await this.id(tenant), dto, {
      holdAlways: true,
    });
  }
}
