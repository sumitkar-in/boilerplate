import { Injectable } from '@nestjs/common';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  AllocationsService,
  PartiesService,
  PartyCreditService,
  PartyExtrasService,
} from '../accounting';
import { LoyaltyService } from './loyalty.service';
import { RetailSettingsService } from './settings.service';
import { BillsService } from './bills.service';

/** What the shop wants to know about a customer. The money itself lives in Accounting. */
@Injectable()
export class CustomersService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly parties: PartiesService,
    private readonly credit: PartyCreditService,
    private readonly allocations: AllocationsService,
    private readonly bills: BillsService,
    private readonly extras: PartyExtrasService,
    private readonly loyalty: LoyaltyService,
    private readonly settings: RetailSettingsService,
  ) {}

  list(tenant: TenantContext, q: ListQueryDto) {
    return this.parties.customers(tenant, q);
  }

  /** Owed across all branches, because the limit is for the customer as a whole. */
  standing(tenant: TenantContext, partyId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const s = await this.credit.standing(db, partyId);
      const cfg = await this.settings.read(db);
      const today = new Date().toISOString().slice(0, 10);
      return {
        partyId,
        outstandingMinor: s.outstandingMinor.toString(),
        creditLimitMinor: s.limitMinor?.toString() ?? null,
        groupId: await this.extras.groupOf(db, partyId),
        profileType: await this.extras.profileTypeOf(db, partyId),
        points: cfg.loyaltyEnabled
          ? await this.loyalty.balance(db, partyId, today)
          : null,
      };
    });
  }

  billsOf(tenant: TenantContext, partyId: string, q: ListQueryDto) {
    return this.bills.ofParty(tenant, partyId, q);
  }

  /** Receipts, advances and credit notes on the customer's account, in the user's branches. */
  receiptsOf(tenant: TenantContext, partyId: string, q: ListQueryDto) {
    return this.allocations.settlements(tenant, {
      partyId,
      direction: 'receivable',
      show: 'all',
      limit: q.limit,
      offset: q.offset,
    });
  }
}
