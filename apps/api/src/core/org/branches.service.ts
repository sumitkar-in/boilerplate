import { BadRequestException, Injectable } from '@nestjs/common';
import { eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../common/crud/crud.helpers';
import { TenantCrudService } from '../common/crud/tenant-crud.service';
import { TenantDbService } from '../database/tenant-db.service';
import { branches } from '../database/schema/tenant-schema';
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

/**
 * Branches (ADR 0089). Other modules hold a branch id with no foreign key, so they call `assertUsable`
 * inside their own transaction before saving one.
 */
@Injectable()
export class BranchesService extends TenantCrudService<typeof branches> {
  private readonly registrationChecks: BranchRegistrationCheck[] = [];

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
    return super.createFromDto(tenant, dto);
  }

  override async updateFromDto(tenant: TenantContext, id: string, dto: object) {
    await this.checkRegistration(tenant, id, dto);
    return super.updateFromDto(tenant, id, dto);
  }

  /** The tax jurisdiction of a branch; with no branch given, of the tenant's only active one. */
  /** A branch's own state and registration number, when it has them. */
  async registrationOf(db: NodePgDatabase, id: string) {
    const [row] = await db
      .select({
        jurisdictionCode: branches.jurisdictionCode,
        taxRegistrationRef: branches.taxRegistrationRef,
      })
      .from(branches)
      .where(eq(branches.id, id));
    return row;
  }

  async jurisdictionOf(
    db: NodePgDatabase,
    id?: string,
  ): Promise<string | undefined> {
    const branchId = id ?? (await this.soleActiveId(db));
    if (!branchId) return undefined;
    const [row] = await db
      .select({ code: branches.jurisdictionCode })
      .from(branches)
      .where(eq(branches.id, branchId));
    return row?.code ?? undefined;
  }

  /** The tax registration reference of a branch, or null when it has none. */
  async registrationRefOf(
    db: NodePgDatabase,
    id: string,
  ): Promise<string | null> {
    const [row] = await db
      .select({ ref: branches.taxRegistrationRef })
      .from(branches)
      .where(eq(branches.id, id));
    return row?.ref ?? null;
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
