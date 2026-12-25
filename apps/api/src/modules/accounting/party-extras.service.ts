import { Injectable } from '@nestjs/common';
import { and, asc, eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { AuditLogService } from '../../core/common/audit-log.service';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { PartyAddressDto } from './dto/party-extras.dto';
import { acParty } from './entities/party';
import { acPartyAddress, acPartyGroup } from './entities/party-extras';

/** A party's delivery addresses and the one group it belongs to. Addresses are PII: audited by id only. */
@Injectable()
export class PartyExtrasService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly audit: AuditLogService,
  ) {}

  addresses(tenant: TenantContext, partyId: string) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(acPartyAddress)
        .where(eq(acPartyAddress.partyId, partyId))
        .orderBy(asc(acPartyAddress.label))
        .limit(50),
    );
  }

  async addAddress(
    tenant: TenantContext,
    partyId: string,
    dto: PartyAddressDto,
  ) {
    const row = await this.tenantDb.withTenantDb(tenant, async (db) => {
      await this.party(db, partyId);
      const [r] = await db
        .insert(acPartyAddress)
        .values({ partyId, ...dto })
        .returning();
      return r;
    });
    await this.log(tenant, 'accounting.party.address.add', {
      partyId,
      addressId: row.id,
    });
    return row;
  }

  async removeAddress(tenant: TenantContext, partyId: string, id: string) {
    await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [r] = await db
        .delete(acPartyAddress)
        .where(
          and(eq(acPartyAddress.id, id), eq(acPartyAddress.partyId, partyId)),
        )
        .returning({ id: acPartyAddress.id });
      assertFound(r, 'Address');
    });
    await this.log(tenant, 'accounting.party.address.remove', {
      partyId,
      addressId: id,
    });
    return { id };
  }

  /** One address of this party, or nothing: an address of another party is not used. */
  address(tenant: TenantContext, partyId: string, id: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [r] = await db
        .select()
        .from(acPartyAddress)
        .where(
          and(eq(acPartyAddress.id, id), eq(acPartyAddress.partyId, partyId)),
        );
      return r ?? null;
    });
  }

  groups(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(acPartyGroup).orderBy(asc(acPartyGroup.name)).limit(500),
    );
  }

  createGroup(tenant: TenantContext, name: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [r] = await db
        .insert(acPartyGroup)
        .values({ name: name.trim() })
        .returning();
      return r;
    });
  }

  removeGroup(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [r] = await db
        .delete(acPartyGroup)
        .where(eq(acPartyGroup.id, id))
        .returning({ id: acPartyGroup.id });
      return assertFound(r, 'Group');
    });
  }

  assign(tenant: TenantContext, partyId: string, groupId: string | null) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await this.party(db, partyId);
      if (groupId) {
        const [g] = await db
          .select({ id: acPartyGroup.id })
          .from(acPartyGroup)
          .where(eq(acPartyGroup.id, groupId));
        assertFound(g, 'Group');
      }
      await db.update(acParty).set({ groupId }).where(eq(acParty.id, partyId));
      return { partyId, groupId };
    });
  }

  setProfileType(
    tenant: TenantContext,
    partyId: string,
    profileType: 'individual' | 'business',
  ) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await this.party(db, partyId);
      await db
        .update(acParty)
        .set({ profileType })
        .where(eq(acParty.id, partyId));
      return { partyId, profileType };
    });
  }

  /** Party names by id, for reports outside this module. */
  async namesOf(db: NodePgDatabase, ids: readonly string[]) {
    const rows = ids.length
      ? await db
          .select({ id: acParty.id, name: acParty.name })
          .from(acParty)
          .where(inArray(acParty.id, [...ids]))
      : [];
    return new Map(rows.map((r) => [r.id, r.name]));
  }

  async groupOf(db: NodePgDatabase, partyId: string) {
    return (await this.party(db, partyId)).groupId;
  }

  async profileTypeOf(db: NodePgDatabase, partyId: string) {
    return (await this.party(db, partyId)).profileType;
  }

  private async party(db: NodePgDatabase, id: string) {
    const [p] = await db
      .select({
        id: acParty.id,
        groupId: acParty.groupId,
        profileType: acParty.profileType,
      })
      .from(acParty)
      .where(eq(acParty.id, id));
    return assertFound(p, 'Party');
  }

  private log(tenant: TenantContext, action: string, metadata: object) {
    return this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action,
      metadata: metadata as Record<string, unknown>,
    });
  }
}
