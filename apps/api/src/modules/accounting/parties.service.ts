import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import {
  and,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  ne,
  sql,
  type SQL,
} from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { PartyControlKind } from '@boilerplate/contracts';
import { TenantCrudService } from '../../core/common/crud/tenant-crud.service';
import { gstinProblem, isGstin } from '../../core/common/gstin';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import { AuditLogService } from '../../core/common/audit-log.service';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  PartyRuleError,
  assertPartyCode,
  ledgerName,
  ledgersFor,
  partyLedgerCode,
} from './domain/party';
import type { CreatePartyDto } from './dto/create-party.dto';
import type { QueryPartiesDto } from './dto/query-parties.dto';
import type { UpdatePartyDto } from './dto/update-party.dto';
import { acLedger } from './entities/ledger';
import { acParty } from './entities/party';
import { acPartyDetails, acPartyTaxIdHistory } from './entities/party-details';
import { acVoucherLine } from './entities/voucher';
import { PartyDetailsService } from './party-details.service';
import { AccountingSettingsService } from './settings.service';

@Injectable()
export class PartiesService extends TenantCrudService<typeof acParty> {
  constructor(
    tenantDb: TenantDbService,
    private readonly settings: AccountingSettingsService,
    private readonly details: PartyDetailsService,
    private readonly audit: AuditLogService,
  ) {
    super(tenantDb, acParty, 'Party', {
      fields: {
        name: acParty.name,
        code: acParty.code,
        kind: acParty.kind,
        profileType: acParty.profileType,
        email: acParty.email,
        phone: acParty.phone,
        taxId: acParty.taxId,
        isActive: acParty.isActive,
        createdAt: acParty.createdAt,
      },
      searchFields: ['name', 'code', 'email', 'phone'],
      defaultSort: { field: 'name', direction: 'asc' },
    });
  }

  /** Parties that can be sold to. */
  customers(tenant: TenantContext, query: ListQueryDto) {
    return this.ofKind(tenant, query, 'customer');
  }

  /** Parties that can be bought from. */
  suppliers(tenant: TenantContext, query: ListQueryDto) {
    return this.ofKind(tenant, query, 'vendor');
  }

  private ofKind(
    tenant: TenantContext,
    query: ListQueryDto,
    kind: 'customer' | 'vendor',
  ) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(
        db,
        acParty,
        query,
        {
          fields: {
            name: acParty.name,
            code: acParty.code,
            phone: acParty.phone,
            email: acParty.email,
            profileType: acParty.profileType,
          },
          searchFields: ['name', 'code', 'email', 'phone'],
          defaultSort: { field: 'name', direction: 'asc' },
        },
        [inArray(acParty.kind, [kind, 'both'])],
      ),
    );
  }

  /** Creates the party and its sub-ledger(s) in one transaction. Needs the default chart (or its trade groups). */
  override createFromDto(tenant: TenantContext, dto: CreatePartyDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction((tx) => this.createInTx(tx, dto)),
    );
  }

  /**
   * The same work inside the caller's transaction, so an event handler can commit the party with its
   * inbox row. `crmAccountId` links the party to the CRM account it came from (unique).
   */
  async createInTx(
    tx: NodePgDatabase,
    dto: CreatePartyDto,
    crmAccountId?: string,
  ) {
    try {
      assertPartyCode(dto.code);
    } catch (e) {
      if (e instanceof PartyRuleError) throw new BadRequestException(e.message);
      throw e;
    }
    const wrong = gstinProblem(dto.taxId);
    if (wrong) throw new BadRequestException(wrong);
    const need = ledgersFor(dto.kind);
    const makeLedger = async (kind: PartyControlKind) => {
      const control = await this.settings.partyControl(tx, kind);
      const [l] = await tx
        .insert(acLedger)
        .values({
          name: ledgerName(dto.name),
          code: partyLedgerCode(control.codeTemplate, dto.code),
          nature: control.nature as 'asset' | 'liability',
          groupId: control.groupId,
          isContra: false,
          isSystem: false,
        })
        .returning({ id: acLedger.id });
      return l.id;
    };
    const receivableLedgerId = need.receivable
      ? await makeLedger('receivable')
      : null;
    const payableLedgerId = need.payable ? await makeLedger('payable') : null;
    const [row] = await tx
      .insert(acParty)
      .values({
        code: dto.code,
        name: dto.name.trim(),
        kind: dto.kind,
        receivableLedgerId,
        payableLedgerId,
        email: dto.email ?? null,
        phone: dto.phone ?? null,
        taxId: dto.taxId ?? null,
        profileType:
          dto.profileType ?? (isGstin(dto.taxId) ? 'business' : null),
        crmAccountId: crmAccountId ?? null,
      })
      .returning();
    return row;
  }

  /** The party already linked to a CRM account, if any (inside the caller's transaction). */
  /** A party's name and contact details for a printed document. PII: never log the result. */
  contact(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .select({
          name: acParty.name,
          taxId: acParty.taxId,
          phone: acParty.phone,
          email: acParty.email,
          address: acPartyDetails.address,
          city: acPartyDetails.city,
          postalCode: acPartyDetails.postalCode,
        })
        .from(acParty)
        .leftJoin(acPartyDetails, eq(acPartyDetails.partyId, acParty.id))
        .where(eq(acParty.id, id));
      return row ?? null;
    });
  }

  /** Active customers with an email, changed after `since`, in pages by id: for sending to another system. */
  customersChanged(
    tenant: TenantContext,
    since: Date | null,
    after: string | null,
    limit: number,
  ) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          id: acParty.id,
          name: acParty.name,
          email: sql<string>`${acParty.email}`,
          phone: acParty.phone,
        })
        .from(acParty)
        .where(
          and(
            ne(acParty.kind, 'vendor'),
            eq(acParty.isActive, true),
            isNotNull(acParty.email),
            ne(acParty.email, ''),
            since ? gt(acParty.updatedAt, since) : undefined,
            after ? gt(acParty.id, after) : undefined,
          ),
        )
        .orderBy(acParty.id)
        .limit(limit),
    );
  }

  async findByCrmAccountInTx(tx: NodePgDatabase, crmAccountId: string) {
    const [row] = await tx
      .select({ id: acParty.id })
      .from(acParty)
      .where(eq(acParty.crmAccountId, crmAccountId));
    return row ?? null;
  }

  /** The list with the registration type filter, which lives in the details table. */
  list(tenant: TenantContext, query: QueryPartiesDto = {}) {
    const extra: SQL[] = [];
    if (query.registrationType === 'none') {
      extra.push(
        sql`NOT EXISTS (SELECT 1 FROM ac_party_details d WHERE d.party_id = ${acParty.id} AND d.registration_type IS NOT NULL)`,
      );
    } else if (query.registrationType) {
      extra.push(
        sql`EXISTS (SELECT 1 FROM ac_party_details d WHERE d.party_id = ${acParty.id} AND d.registration_type = ${query.registrationType})`,
      );
    }
    return this.findAll(tenant, query, extra);
  }

  /** Every party's code, for files that name parties by it. */
  codes(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.select({ id: acParty.id, code: acParty.code }).from(acParty),
    );
  }

  /** A party by its code, ignoring case, or null. */
  findByCode(tenant: TenantContext, code: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .select({ id: acParty.id })
        .from(acParty)
        .where(sql`lower(${acParty.code}) = lower(${code})`);
      return row ?? null;
    });
  }

  /** A rename also renames the sub-ledgers, so statements read the same as the party. */
  override updateFromDto(
    tenant: TenantContext,
    id: string,
    dto: UpdatePartyDto,
  ) {
    return this.updateParty(tenant, id, dto);
  }

  /** The tax id changes of a party, newest first. The ids are PII: readers need the parties read permission. */
  taxIdHistory(tenant: TenantContext, partyId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [party] = await db
        .select({ id: acParty.id })
        .from(acParty)
        .where(eq(acParty.id, partyId));
      assertFound(party, 'Party');
      return db
        .select()
        .from(acPartyTaxIdHistory)
        .where(eq(acPartyTaxIdHistory.partyId, partyId))
        .orderBy(desc(acPartyTaxIdHistory.createdAt));
    });
  }

  private async updateParty(
    tenant: TenantContext,
    id: string,
    dto: UpdatePartyDto,
  ) {
    let taxIdChanged = false;
    const saved = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [current] = await tx
          .select()
          .from(acParty)
          .where(eq(acParty.id, id))
          .for('update');
        assertFound(current, 'Party');
        const name = dto.name?.trim() ?? current.name;
        const [row] = await tx
          .update(acParty)
          .set({
            name,
            email: dto.email === undefined ? current.email : dto.email,
            phone: dto.phone === undefined ? current.phone : dto.phone,
            taxId: dto.taxId === undefined ? current.taxId : dto.taxId,
            isActive: dto.isActive ?? current.isActive,
            profileType: dto.profileType ?? current.profileType,
            updatedAt: new Date(),
          })
          .where(eq(acParty.id, id))
          .returning();
        if (row.taxId !== current.taxId) {
          const problem = gstinProblem(row.taxId);
          if (problem) throw new BadRequestException(problem);
          await this.details.assertAfterTaxIdChange(tx, id, row.taxId);
          await tx.insert(acPartyTaxIdHistory).values({
            partyId: id,
            previousTaxId: current.taxId,
            newTaxId: row.taxId,
            changedBy: tenant.userId,
          });
          taxIdChanged = true;
        }
        if (name !== current.name) {
          const ids = [
            current.receivableLedgerId,
            current.payableLedgerId,
          ].filter((v): v is string => v !== null);
          if (ids.length > 0) {
            await tx
              .update(acLedger)
              .set({ name: ledgerName(name), updatedAt: new Date() })
              .where(inArray(acLedger.id, ids));
          }
        }
        return row;
      }),
    );
    if (taxIdChanged) {
      await this.audit.log({
        tenantId: tenant.tenantId,
        userId: tenant.userId,
        action: 'accounting.party.tax-id-changed',
        metadata: { partyId: id },
      });
    }
    return saved;
  }

  /** Deleting is only for a party nothing was ever posted to; otherwise deactivate it. */
  override remove(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [party] = await tx
          .select()
          .from(acParty)
          .where(eq(acParty.id, id))
          .for('update');
        assertFound(party, 'Party');
        const [changed] = await tx
          .select({ id: acPartyTaxIdHistory.id })
          .from(acPartyTaxIdHistory)
          .where(eq(acPartyTaxIdHistory.partyId, id))
          .limit(1);
        if (changed) {
          throw new ConflictException(
            'A party whose tax id changed keeps its history; deactivate it instead',
          );
        }
        const ids = [party.receivableLedgerId, party.payableLedgerId].filter(
          (v): v is string => v !== null,
        );
        const [posted] = await tx
          .select({ id: acVoucherLine.id })
          .from(acVoucherLine)
          .where(inArray(acVoucherLine.ledgerId, ids))
          .limit(1);
        if (posted) {
          throw new ConflictException(
            'A party with postings cannot be deleted; deactivate it instead',
          );
        }
        await tx.delete(acParty).where(eq(acParty.id, id));
        if (ids.length > 0) {
          await tx
            .delete(acLedger)
            .where(
              and(inArray(acLedger.id, ids), eq(acLedger.isSystem, false)),
            );
        }
        return { ok: true };
      }),
    );
  }
}
