import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { assertFound } from '../common/crud/crud.helpers';
import { TenantDbService } from '../database/tenant-db.service';
import type { TenantContext } from '../tenants/tenant-context';
import { approvalChain } from './approvals.schema';
import type { ChainDto } from './dto/approval.dto';

/** Chains are versioned tenant data: saving a name again retires the old version and adds the next. */
@Injectable()
export class ChainsService {
  constructor(private readonly tenantDb: TenantDbService) {}

  list(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(approvalChain)
        .where(eq(approvalChain.isActive, true))
        .orderBy(asc(approvalChain.subject), desc(approvalChain.priority)),
    );
  }

  save(tenant: TenantContext, dto: ChainDto) {
    const same = and(
      eq(approvalChain.subject, dto.subject),
      sql`lower(${approvalChain.name}) = lower(${dto.name})`,
    );
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [last] = await tx
          .select({ version: approvalChain.version })
          .from(approvalChain)
          .where(same)
          .orderBy(desc(approvalChain.version))
          .limit(1);
        await tx.update(approvalChain).set({ isActive: false }).where(same);
        const [row] = await tx
          .insert(approvalChain)
          .values({
            subject: dto.subject,
            name: dto.name,
            priority: dto.priority,
            conditions: dto.conditions,
            steps: dto.steps,
            version: (last?.version ?? 0) + 1,
            createdBy: tenant.userId,
          })
          .returning();
        return row;
      }),
    );
  }

  /** Stops a chain applying to new requests; open ones keep the steps they started with. */
  async retire(tenant: TenantContext, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(approvalChain)
        .set({ isActive: false })
        .where(eq(approvalChain.id, id))
        .returning(),
    );
    return assertFound(row, 'Approval chain');
  }
}
