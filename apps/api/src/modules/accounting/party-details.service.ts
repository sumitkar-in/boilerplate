import { BadRequestException, Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { AuditLogService } from '../../core/common/audit-log.service';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { assertDetailsConsistent } from './domain/party-details';
import { PartyRuleError } from './domain/party';
import type { PartyDetailsDto } from './dto/party-details.dto';
import { acParty } from './entities/party';
import { acPartyDetails } from './entities/party-details';
import { acPartyTaxProfile } from './entities/tax';
import { PARTY_RULES } from './rules/presets/party-rules';

type Db = NodePgDatabase;

const EMPTY = {
  registrationType: null,
  contactPerson: null,
  address: null,
  city: null,
  postalCode: null,
  msmeClass: null,
  agreedCreditDays: null,
};

/** Registration and contact details of a party. The values are PII: audited by field name only, never by value. */
@Injectable()
export class PartyDetailsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly audit: AuditLogService,
  ) {}

  async get(tenant: TenantContext, partyId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      assertFound(await this.party(db, partyId), 'Party');
      const [row] = await db
        .select()
        .from(acPartyDetails)
        .where(eq(acPartyDetails.partyId, partyId));
      return { ...EMPTY, ...(row ?? { partyId }) };
    });
  }

  async put(tenant: TenantContext, partyId: string, dto: PartyDetailsDto) {
    const saved = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [party] = await tx
          .select()
          .from(acParty)
          .where(eq(acParty.id, partyId))
          .for('update');
        assertFound(party, 'Party');
        const [current] = await tx
          .select()
          .from(acPartyDetails)
          .where(eq(acPartyDetails.partyId, partyId));
        const next = {
          registrationType:
            dto.registrationType === undefined
              ? (current?.registrationType ?? null)
              : dto.registrationType,
          contactPerson:
            dto.contactPerson === undefined
              ? (current?.contactPerson ?? null)
              : dto.contactPerson,
          address:
            dto.address === undefined
              ? (current?.address ?? null)
              : dto.address,
          city: dto.city === undefined ? (current?.city ?? null) : dto.city,
          postalCode:
            dto.postalCode === undefined
              ? (current?.postalCode ?? null)
              : dto.postalCode,
          msmeClass:
            dto.msmeClass === undefined
              ? (current?.msmeClass ?? null)
              : dto.msmeClass,
          agreedCreditDays:
            dto.agreedCreditDays === undefined
              ? (current?.agreedCreditDays ?? null)
              : dto.agreedCreditDays,
        };
        await this.assertConsistent(
          tx,
          partyId,
          party.taxId,
          next.registrationType,
        );
        const [row] = await tx
          .insert(acPartyDetails)
          .values({ partyId, ...next })
          .onConflictDoUpdate({
            target: acPartyDetails.partyId,
            set: { ...next, updatedAt: sql`now()` },
          })
          .returning();
        return row;
      }),
    );
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.party.details',
      metadata: { partyId, fields: Object.keys(dto) },
    });
    return saved;
  }

  /** Re-checks a party after its tax id changed: the registration type it already has must still fit. */
  async assertAfterTaxIdChange(db: Db, partyId: string, taxId: string | null) {
    const [row] = await db
      .select({ type: acPartyDetails.registrationType })
      .from(acPartyDetails)
      .where(eq(acPartyDetails.partyId, partyId));
    await this.assertConsistent(db, partyId, taxId, row?.type ?? null);
  }

  private party(db: Db, id: string) {
    return db
      .select()
      .from(acParty)
      .where(eq(acParty.id, id))
      .then((r) => r[0]);
  }

  private async assertConsistent(
    db: Db,
    partyId: string,
    taxId: string | null,
    registrationType: string | null,
  ) {
    const [profile] = await db
      .select({ code: acPartyTaxProfile.jurisdictionCode })
      .from(acPartyTaxProfile)
      .where(eq(acPartyTaxProfile.partyId, partyId));
    try {
      assertDetailsConsistent(PARTY_RULES.data, {
        registrationType,
        taxId,
        jurisdictionCode: profile?.code ?? null,
      });
    } catch (e) {
      if (e instanceof PartyRuleError) throw new BadRequestException(e.message);
      throw e;
    }
  }
}
