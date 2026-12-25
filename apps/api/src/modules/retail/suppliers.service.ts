import { Injectable } from '@nestjs/common';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  AllocationsService,
  OpenBillsService,
  PartiesService,
  PartyCreditService,
} from '../accounting';

/** What the shop owes its suppliers. The money itself lives in Accounting. */
@Injectable()
export class SuppliersService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly parties: PartiesService,
    private readonly credit: PartyCreditService,
    private readonly allocations: AllocationsService,
    private readonly openBills: OpenBillsService,
  ) {}

  list(tenant: TenantContext, q: ListQueryDto) {
    return this.parties.suppliers(tenant, q);
  }

  /** Owed across all branches: it is one account with the supplier. */
  standing(tenant: TenantContext, partyId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => ({
      partyId,
      outstandingMinor: (await this.credit.payable(db, partyId)).toString(),
    }));
  }

  /** Unpaid supplier bills in the user's branches, soonest due first; of one supplier, or of all. */
  dues(tenant: TenantContext, q: ListQueryDto, partyId?: string) {
    return this.openBills.list(tenant, {
      partyId,
      direction: 'payable',
      status: 'open',
      limit: q.limit,
      offset: q.offset,
    });
  }

  payments(tenant: TenantContext, partyId: string, q: ListQueryDto) {
    return this.allocations.settlements(tenant, {
      partyId,
      direction: 'payable',
      show: 'all',
      limit: q.limit,
      offset: q.offset,
    });
  }
}
