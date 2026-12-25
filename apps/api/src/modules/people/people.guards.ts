import { hrTeamMember } from './entities/hr-team';
import { hrBankChange } from './entities/hr-bank-change';
import { hrJobChange, hrSuspension } from './entities/hr-job-change';
import {
  hrExperience,
  hrNote,
  hrQualification,
} from './entities/hr-background';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { hrProfile } from './entities/hr';
import { hrAddress } from './entities/hr-address';
import { hrDocument } from './entities/hr-document';
import { hrPersonal } from './entities/hr-personal';
import { hrRelation } from './entities/hr-relation';
import { hrUserLink } from './entities/hr-user-link';

const TABLES = [
  hrProfile,
  hrPersonal,
  hrAddress,
  hrRelation,
  hrDocument,
  hrUserLink,
  hrQualification,
  hrExperience,
  hrNote,
  hrJobChange,
  hrSuspension,
  hrBankChange,
  hrTeamMember,
];

/** Stops an employee with HR records from being deleted and leaving them orphaned. */
@Injectable()
export class PeopleGuards implements OnModuleInit {
  constructor(
    private readonly employees: EmployeesService,
    private readonly tenantDb: TenantDbService,
  ) {}

  onModuleInit() {
    this.employees.registerDeletionGuard((t, id) => this.reason(t, id));
  }

  private async reason(tenant: TenantContext, employeeId: string) {
    if (!tenant.enabledFeatures.has('people')) return null;
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      for (const table of TABLES) {
        const [row] = await db
          .select({ id: table.id })
          .from(table)
          .where(eq(table.employeeId, employeeId))
          .limit(1);
        if (row)
          return 'This employee has HR records. Record that they left instead of deleting them';
      }
      return null;
    });
  }
}
