import { BadRequestException, Injectable } from '@nestjs/common';
import { asc, eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../common/crud/crud.helpers';
import { TenantCrudService } from '../common/crud/tenant-crud.service';
import { TenantDbService } from '../database/tenant-db.service';
import { branches, legalEntities } from '../database/schema/tenant-schema';
import type { TenantContext } from '../tenants/tenant-context';

export type LegalEntity = typeof legalEntities.$inferSelect;
type EntityRegistrationCheck = (
  db: NodePgDatabase,
  registration: {
    jurisdictionCode: string | null;
    taxRegistrationRef: string | null;
  },
) => Promise<void>;

/** The key of the company behind the tenant, where entities are told apart. */
export const MAIN_ENTITY = 'main';

/** A GSTIN carries its owner's PAN in the third to twelfth characters. */
export const gstinFitsPan = (gstin?: string | null, pan?: string | null) =>
  !gstin || !pan || gstin.length !== 15 || gstin.slice(2, 12) === pan;

@Injectable()
export class LegalEntitiesService extends TenantCrudService<
  typeof legalEntities
> {
  constructor(tenantDb: TenantDbService) {
    super(tenantDb, legalEntities, 'Company', {
      fields: {
        code: legalEntities.code,
        name: legalEntities.name,
        isActive: legalEntities.isActive,
        createdAt: legalEntities.createdAt,
      },
      searchFields: ['code', 'name'],
      defaultSort: { field: 'code', direction: 'asc' },
    });
  }

  private readonly registrationChecks: EntityRegistrationCheck[] = [];

  addRegistrationCheck(check: EntityRegistrationCheck): void {
    this.registrationChecks.push(check);
  }

  private async assertRegistration(
    tenant: TenantContext,
    next: Partial<LegalEntity>,
  ) {
    if (!gstinFitsPan(next.gstin, next.panNumber))
      throw new BadRequestException('The GSTIN does not belong to this PAN');
    if (next.gstin && !next.jurisdictionCode)
      throw new BadRequestException('Choose the state of the GSTIN');
    await this.tenantDb.withTenantDb(tenant, async (db) => {
      for (const check of this.registrationChecks)
        await check(db, {
          jurisdictionCode: next.jurisdictionCode ?? null,
          taxRegistrationRef: next.gstin ?? null,
        });
    });
  }

  override async createFromDto(tenant: TenantContext, dto: object) {
    const next = dto as Partial<LegalEntity>;
    await this.assertRegistration(tenant, next);
    return super.createFromDto(tenant, dto);
  }

  override async updateFromDto(tenant: TenantContext, id: string, dto: object) {
    const next = dto as Partial<LegalEntity>;
    const now = (await this.findOne(tenant, id)) as LegalEntity;
    const changes = (['gstin', 'panNumber', 'jurisdictionCode'] as const).some(
      (k) => next[k] !== undefined && next[k] !== now[k],
    );
    if (changes) await this.assertRegistration(tenant, { ...now, ...next });
    return super.updateFromDto(tenant, id, dto);
  }

  /** The company a branch belongs to; null for the main one, and for no branch at all. */
  async ofBranch(
    db: NodePgDatabase,
    branchId: string | null | undefined,
  ): Promise<LegalEntity | null> {
    if (!branchId) return null;
    const [row] = await db
      .select({ entity: legalEntities })
      .from(branches)
      .innerJoin(legalEntities, eq(legalEntities.id, branches.entityId))
      .where(eq(branches.id, branchId));
    return row?.entity ?? null;
  }

  forBranch(tenant: TenantContext, branchId: string | null | undefined) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      this.ofBranch(db, branchId),
    );
  }

  /** Which company each branch is in, by branch id; branches of the main company are left out. */
  async byBranch(db: NodePgDatabase): Promise<Map<string, string>> {
    const rows = await db
      .select({ id: branches.id, entityId: branches.entityId })
      .from(branches);
    return new Map(
      rows.flatMap((r) => (r.entityId ? [[r.id, r.entityId] as const] : [])),
    );
  }

  /** Every company, for report columns and pickers. */
  all(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(legalEntities).orderBy(asc(legalEntities.code)),
    );
  }

  /** True when every branch named (null: none) is of one company. */
  async sameCompany(
    db: NodePgDatabase,
    ids: ReadonlyArray<string | null | undefined>,
  ): Promise<boolean> {
    const named = ids.filter((id): id is string => Boolean(id));
    const rows = named.length
      ? await db
          .select({ id: branches.id, entityId: branches.entityId })
          .from(branches)
          .where(inArray(branches.id, named))
      : [];
    const of = new Map(rows.map((r) => [r.id, r.entityId]));
    return (
      new Set(ids.map((id) => (id ? (of.get(id) ?? null) : null))).size <= 1
    );
  }

  async assertUsableEntity(tenant: TenantContext, id: string) {
    const row = assertFound(
      (await this.findOne(tenant, id)) as LegalEntity | undefined,
      'Company',
    );
    if (!row.isActive) throw new BadRequestException('Company is inactive');
    return row;
  }
}
