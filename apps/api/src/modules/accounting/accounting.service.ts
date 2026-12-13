import { Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { acLedger } from './entities/ledger';

/** Public surface of the accounting module; other modules use this, never the entities. */
@Injectable()
export class AccountingService {
  constructor(private readonly tenantDb: TenantDbService) {}

  async findLedgerByCode(tenant: TenantContext, code: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(acLedger)
        .where(sql`lower(${acLedger.code}) = lower(${code})`)
        .limit(1),
    );
    return row ?? null;
  }
}
