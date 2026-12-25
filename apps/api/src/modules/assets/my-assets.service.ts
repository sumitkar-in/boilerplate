import { ConflictException, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, inArray, ne, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { UserLinksService } from '../people';
import { assetsAsset } from './entities/asset';
import {
  assetsCustodyAcknowledgement,
  assetsCustodyHistory,
} from './entities/custody-history';

/** What the signed-in employee holds, and their confirmation that they received it. */
@Injectable()
export class MyAssetsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly links: UserLinksService,
  ) {}

  async list(tenant: TenantContext) {
    const me = await this.me(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const assets = await db
        .select({
          id: assetsAsset.id,
          name: assetsAsset.name,
          serialNumber: assetsAsset.serialNumber,
          brand: assetsAsset.brand,
          model: assetsAsset.model,
        })
        .from(assetsAsset)
        .where(this.held(me))
        .orderBy(asc(assetsAsset.name));
      const handovers = await this.handovers(
        db,
        me,
        assets.map((a) => a.id),
      );
      return assets.map((a) => ({
        ...a,
        receivedAt: handovers.get(a.id)?.createdAt ?? null,
        acknowledgedAt: handovers.get(a.id)?.acknowledgedAt ?? null,
      }));
    });
  }

  /** Only the current holder, and only once. */
  async acknowledge(tenant: TenantContext, assetId: string) {
    const me = await this.me(tenant);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [asset] = await tx
          .select({ id: assetsAsset.id })
          .from(assetsAsset)
          .where(and(eq(assetsAsset.id, assetId), this.held(me)))
          .for('update');
        assertFound(asset, 'Asset assigned to you');
        const handover = assertFound(
          (await this.handovers(tx, me, [assetId])).get(assetId),
          'Hand-over record',
        );
        const [row] = await tx
          .insert(assetsCustodyAcknowledgement)
          .values({ historyId: handover.id, acknowledgedBy: tenant.userId })
          .onConflictDoNothing()
          .returning();
        if (!row) throw new ConflictException('Already acknowledged');
        return { acknowledgedAt: row.acknowledgedAt };
      }),
    );
  }

  private async me(tenant: TenantContext) {
    const id = await this.links.employeeIdFor(tenant, tenant.userId);
    assertFound(id, 'Employee record for this login');
    return id;
  }

  private held(employeeId: string) {
    return and(
      eq(assetsAsset.custodianEmployeeId, employeeId),
      ne(assetsAsset.status, 'disposed'),
    );
  }

  /** The latest row that handed each asset to this person; moving it between places is not a hand-over. */
  private async handovers(
    db: NodePgDatabase,
    employeeId: string,
    assetIds: string[],
  ) {
    const latest = new Map<
      string,
      { id: string; createdAt: Date; acknowledgedAt: Date | null }
    >();
    if (!assetIds.length) return latest;
    const rows = await db
      .select({
        id: assetsCustodyHistory.id,
        assetId: assetsCustodyHistory.assetId,
        createdAt: assetsCustodyHistory.createdAt,
        acknowledgedAt: assetsCustodyAcknowledgement.acknowledgedAt,
      })
      .from(assetsCustodyHistory)
      .leftJoin(
        assetsCustodyAcknowledgement,
        eq(assetsCustodyAcknowledgement.historyId, assetsCustodyHistory.id),
      )
      .where(
        and(
          inArray(assetsCustodyHistory.assetId, assetIds),
          eq(assetsCustodyHistory.toEmployeeId, employeeId),
          sql`${assetsCustodyHistory.fromEmployeeId} is distinct from ${assetsCustodyHistory.toEmployeeId}`,
        ),
      )
      .orderBy(desc(assetsCustodyHistory.createdAt));
    for (const row of rows)
      if (!latest.has(row.assetId)) latest.set(row.assetId, row);
    return latest;
  }
}
