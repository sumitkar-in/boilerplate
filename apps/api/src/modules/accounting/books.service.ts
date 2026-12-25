import { Injectable } from '@nestjs/common';
import { asc, eq, inArray, or } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { acBankAccount } from './entities/bank-account';
import { acGroup } from './entities/group';
import { acLedger } from './entities/ledger';

/** Which ledgers the cash book and the bank book are kept on. */
@Injectable()
export class BooksService {
  constructor(private readonly tenantDb: TenantDbService) {}

  /** Ledgers under the chart's cash or bank group, however deep; a registered bank account counts too. */
  ledgers(tenant: TenantContext, kind: 'cash' | 'bank') {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const groups = await db
        .select({
          id: acGroup.id,
          parentId: acGroup.parentId,
          templateCode: acGroup.templateCode,
        })
        .from(acGroup);
      const inBook = new Set(
        groups.filter((g) => g.templateCode === kind).map((g) => g.id),
      );
      for (let size = -1; size !== inBook.size;) {
        size = inBook.size;
        for (const g of groups)
          if (g.parentId && inBook.has(g.parentId)) inBook.add(g.id);
      }
      const linked =
        kind === 'bank'
          ? await db
              .select({ ledgerId: acBankAccount.ledgerId })
              .from(acBankAccount)
          : [];
      if (inBook.size === 0 && linked.length === 0) return { rows: [] };
      const rows = await db
        .select({ id: acLedger.id, code: acLedger.code, name: acLedger.name })
        .from(acLedger)
        .innerJoin(acGroup, eq(acGroup.id, acLedger.groupId))
        .where(
          or(
            inArray(acLedger.groupId, [...inBook]),
            inArray(
              acLedger.id,
              linked.map((l) => l.ledgerId),
            ),
          ),
        )
        .orderBy(asc(acLedger.code));
      return { rows };
    });
  }
}
