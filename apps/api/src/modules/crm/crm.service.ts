import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AccountsService } from './accounts.service';
import { crmAccount } from './entities/account';

/**
 * The only surface other modules may use (exported through index.ts). Accounting links a CRM account
 * to its accounting party through this service, never by touching CRM tables.
 */
@Injectable()
export class CrmService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly accounts: AccountsService,
  ) {}

  getAccount(tenant: TenantContext, accountId: string) {
    return this.accounts.findOne(tenant, accountId);
  }

  /** Reads what a consumer needs to make a party, inside the caller's transaction (same tenant schema). */
  async getAccountInTx(tx: NodePgDatabase, accountId: string) {
    const [row] = await tx
      .select({
        id: crmAccount.id,
        name: crmAccount.name,
        email: crmAccount.email,
        phone: crmAccount.phone,
        accountingPartyId: crmAccount.accountingPartyId,
      })
      .from(crmAccount)
      .where(eq(crmAccount.id, accountId));
    return assertFound(row, 'Account');
  }

  /** Links an account to its accounting party inside the caller's transaction, so both commit together. */
  async linkAccountingPartyInTx(
    tx: NodePgDatabase,
    accountId: string,
    partyId: string,
  ) {
    const [row] = await tx
      .update(crmAccount)
      .set({ accountingPartyId: partyId, updatedAt: new Date() })
      .where(eq(crmAccount.id, accountId))
      .returning({ id: crmAccount.id });
    assertFound(row, 'Account');
  }

  async linkAccountingParty(
    tenant: TenantContext,
    accountId: string,
    partyId: string,
  ) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(crmAccount)
        .set({ accountingPartyId: partyId, updatedAt: new Date() })
        .where(eq(crmAccount.id, accountId))
        .returning({
          id: crmAccount.id,
          accountingPartyId: crmAccount.accountingPartyId,
        }),
    );
    return assertFound(row, 'Account');
  }
}
