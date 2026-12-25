import { BadRequestException, Injectable } from '@nestjs/common';
import { eq, inArray, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../common/crud/crud.helpers';
import { TenantCrudService } from '../common/crud/tenant-crud.service';
import { TenantDbService } from '../database/tenant-db.service';
import { branches, legalEntities } from '../database/schema/tenant-schema';
import { gstinFitsPan } from './legal-entities.service';
import type { TenantContext } from '../tenants/tenant-context';

export type Branch = typeof branches.$inferSelect;

/** The tax registration details of a branch, as they would be after a write. */
export type BranchRegistration = {
  jurisdictionCode: string | null;
  taxRegistrationRef: string | null;
};
/** Throws 400 when the details are not allowed. Registered by the module that knows the tax rules. */
export type BranchRegistrationCheck = (
  db: NodePgDatabase,
  registration: BranchRegistration,
) => Promise<void>;

/** Throws 409 when a branch has something that keeps it in its company. */
export type BranchCompanyCheck = (
  db: NodePgDatabase,
  branchId: string,
) => Promise<void>;

/**
 * Branches (ADR 0089). Other modules hold a branch id with no foreign key, so they call `assertUsable`
 * inside their own transaction before saving one.
 */
@Injectable()
export class BranchesService extends TenantCrudService<typeof branches> {
  private readonly registrationChecks: BranchRegistrationCheck[] = [];

  private readonly companyChecks: BranchCompanyCheck[] = [];

  addCompanyCheck(check: BranchCompanyCheck): void {
    this.companyChecks.push(check);
  }

  /** A branch's company is a real one, its GSTIN its own, and its history does not move with it. */
  private async checkCompany(
    tenant: TenantContext,
    id: string | undefined,
    dto: { entityId?: string | null; taxRegistrationRef?: string | null },
  ): Promise<void> {
    await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [current] = id
        ? await db.select().from(branches).where(eq(branches.id, id))
        : [];
      const before = current?.entityId ?? null;
      const entityId = dto.entityId === undefined ? before : dto.entityId;
      if (id && entityId !== before)
        for (const check of this.companyChecks) await check(db, id);
      if (!entityId) return;
      const [entity] = await db
        .select()
        .from(legalEntities)
        .where(eq(legalEntities.id, entityId));
      assertFound(entity, 'Company');
      if (entityId !== before && !entity.isActive)
        throw new BadRequestException('Company is inactive');
      const gstin =
        dto.taxRegistrationRef === undefined
          ? current?.taxRegistrationRef
          : dto.taxRegistrationRef;
      if (!gstinFitsPan(gstin, entity.panNumber))
        throw new BadRequestException(
          "The branch's GSTIN does not belong to its company's PAN",
        );
    });
  }

  constructor(tenantDb: TenantDbService) {
    super(tenantDb, branches, 'Branch', {
      fields: {
        code: branches.code,
        name: branches.name,
        city: branches.city,
        state: branches.state,
        branchType: branches.branchType,
        isActive: branches.isActive,
        createdAt: branches.createdAt,
      },
      searchFields: ['code', 'name', 'city'],
      defaultSort: { field: 'code', direction: 'asc' },
    });
  }

  addRegistrationCheck(check: BranchRegistrationCheck): void {
    this.registrationChecks.push(check);
  }

  /** Runs the checks only when a write changes the registration, so old free text stays editable. */
  private async checkRegistration(
    tenant: TenantContext,
    id: string | undefined,
    dto: Partial<BranchRegistration>,
  ): Promise<void> {
    await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [current] = id
        ? await db.select().from(branches).where(eq(branches.id, id))
        : [];
      const pick = (k: keyof BranchRegistration) =>
        (dto[k] === undefined ? current?.[k] : dto[k]) ?? null;
      const next = {
        jurisdictionCode: pick('jurisdictionCode'),
        taxRegistrationRef: pick('taxRegistrationRef'),
      };
      if (
        next.jurisdictionCode === (current?.jurisdictionCode ?? null) &&
        next.taxRegistrationRef === (current?.taxRegistrationRef ?? null)
      )
        return;
      for (const check of this.registrationChecks) await check(db, next);
    });
  }

  override async createFromDto(tenant: TenantContext, dto: object) {
    await this.checkRegistration(tenant, undefined, dto);
    await this.checkCompany(tenant, undefined, dto);
    return super.createFromDto(tenant, dto);
  }

  override async updateFromDto(tenant: TenantContext, id: string, dto: object) {
    await this.checkRegistration(tenant, id, dto);
    await this.checkCompany(tenant, id, dto);
    return super.updateFromDto(tenant, id, dto);
  }

  /**
   * The state and tax number a branch trades under: its own, else its company's. `entityId` is null for the
   * main company, whose own details are the fallback then.
   */
  async registrationOf(db: NodePgDatabase, id: string) {
    const [row] = await db
      .select({
        jurisdictionCode: sql<
          string | null
        >`coalesce(${branches.jurisdictionCode}, ${legalEntities.jurisdictionCode})`,
        taxRegistrationRef: sql<
          string | null
        >`coalesce(${branches.taxRegistrationRef}, ${legalEntities.gstin})`,
        entityId: branches.entityId,
      })
      .from(branches)
      .leftJoin(legalEntities, eq(legalEntities.id, branches.entityId))
      .where(eq(branches.id, id));
    return row;
  }

  /**
   * The state a branch trades from and whether it is a further company's. Such a company never borrows the main
   * company's state or letter of undertaking.
   */
  async homeOf(
    db: NodePgDatabase,
    id: string | undefined,
    mainState: string | null | undefined,
  ) {
    const branchId = id ?? (await this.soleActiveId(db));
    const row = branchId ? await this.registrationOf(db, branchId) : undefined;
    const further = Boolean(row?.entityId);
    return {
      further,
      state:
        row?.jurisdictionCode ??
        (further ? undefined : (mainState ?? undefined)),
    };
  }

  /** The tax jurisdiction of a branch; with no branch given, of the tenant's only active one. */
  async jurisdictionOf(
    db: NodePgDatabase,
    id?: string,
  ): Promise<string | undefined> {
    const branchId = id ?? (await this.soleActiveId(db));
    if (!branchId) return undefined;
    const row = await this.registrationOf(db, branchId);
    return row?.jurisdictionCode ?? undefined;
  }

  /** The tax registration reference of a branch, or null when it has none. */
  async registrationRefOf(
    db: NodePgDatabase,
    id: string,
  ): Promise<string | null> {
    return (await this.registrationOf(db, id))?.taxRegistrationRef ?? null;
  }

  /** The branch to use when none is chosen: the tenant's only active one, if it has exactly one. */
  async soleActiveId(db: NodePgDatabase): Promise<string | undefined> {
    const rows = await db
      .select({ id: branches.id })
      .from(branches)
      .where(eq(branches.isActive, true))
      .limit(2);
    return rows.length === 1 ? rows[0].id : undefined;
  }

  /** Throws 400 unless every id is an existing, active branch of this tenant. For use by other modules. */
  async assertUsable(
    db: NodePgDatabase,
    ids: readonly string[],
  ): Promise<void> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return;
    const rows = await db
      .select({ id: branches.id, isActive: branches.isActive })
      .from(branches)
      .where(inArray(branches.id, unique));
    const byId = new Map(rows.map((r) => [r.id, r.isActive]));
    for (const id of unique) {
      if (byId.get(id) !== true) {
        throw new BadRequestException(
          byId.has(id) ? 'Branch is inactive' : 'Branch does not exist',
        );
      }
    }
  }

  /** One branch by id, or 404. For read-only lookups by other modules. */
  async get(tenant: TenantContext, id: string): Promise<Branch> {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(branches).where(eq(branches.id, id)).limit(1),
    );
    return assertFound(row, 'Branch');
  }
}
