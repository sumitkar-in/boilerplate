import { BadRequestException, Injectable } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  PayrollRuleError,
  dependencyOrder,
  parseFormula,
  referencesOf,
} from './domain/formula';
import type { CreateComponentDto, UpdateComponentDto } from './dto/payroll.dto';
import { prComponent } from './entities/payroll';
import { DEFAULT_COMPONENTS } from './rules/default-components';

const asRule = <T>(fn: () => T): T => {
  try {
    return fn();
  } catch (e) {
    if (e instanceof PayrollRuleError) throw new BadRequestException(e.message);
    throw e;
  }
};

/** Codes of the lines payroll writes itself. */
const RESERVED_LINE_CODES = [
  'ARREAR',
  'REIMBURSEMENT',
  'RECOVERY',
  'LOAN_RECOVERY',
  'INCENTIVE',
  'COMMISSION',
  'BONUS_PAYOUT',
  'OVERTIME',
  'SHIFT_ALLOWANCE',
  'ENCASHMENT',
  'GRATUITY',
];

@Injectable()
export class ComponentsService {
  constructor(private readonly tenantDb: TenantDbService) {}

  list(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(prComponent)
        .orderBy(asc(prComponent.sortOrder), asc(prComponent.code)),
    );
  }

  /** A formula must parse and must not make components depend on each other in a loop. */
  private async check(
    tenant: TenantContext,
    dto: Partial<CreateComponentDto>,
    selfId?: string,
  ) {
    if (dto.calc === 'formula' && !dto.formula)
      throw new BadRequestException('A formula component needs a formula');
    if (dto.calc === 'statutory' && !dto.statutory)
      throw new BadRequestException(
        'A statutory component needs its statutory code',
      );
    if (dto.calc !== 'formula' || !dto.formula) return;
    const own = asRule(() => parseFormula(dto.formula!));
    const all = await this.list(tenant);
    const items = all
      .filter((c) => c.id !== selfId && c.calc === 'formula' && c.formula)
      .map((c) => ({
        code: c.code,
        refs: asRule(() => referencesOf(parseFormula(c.formula!))),
      }));
    items.push({ code: dto.code!, refs: referencesOf(own) });
    asRule(() => dependencyOrder(items));
  }

  /** An earning left out of gross would be charged to expense and owed to nobody: the books would not balance. */
  private assertInGross(dto: { kind?: string; countsInGross?: boolean }) {
    if (dto.kind === 'earning' && dto.countsInGross === false)
      throw new BadRequestException('An earning is part of gross pay');
  }

  /** Adds the default earnings that are missing; anything already there is left as it is. */
  async install(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      // Codes are unique whatever their case, so one already there is left alone.
      const added = await db
        .insert(prComponent)
        .values(DEFAULT_COMPONENTS)
        .onConflictDoNothing()
        .returning({ code: prComponent.code });
      return { added: added.map((c) => c.code) };
    });
  }

  async create(tenant: TenantContext, dto: CreateComponentDto) {
    if (RESERVED_LINE_CODES.includes(dto.code.toUpperCase()))
      throw new BadRequestException(
        `${dto.code} is a line payroll writes itself; choose another code`,
      );
    await this.check(tenant, dto);
    this.assertInGross(dto);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .insert(prComponent)
        .values(dto.kind === 'earning' ? { ...dto, countsInGross: true } : dto)
        .returning();
      return row;
    });
  }

  async update(tenant: TenantContext, id: string, dto: UpdateComponentDto) {
    const current = assertFound(
      (await this.list(tenant)).find((c) => c.id === id),
      'Component',
    );
    await this.check(tenant, { ...current, ...dto } as CreateComponentDto, id);
    this.assertInGross({ kind: current.kind, ...dto });
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .update(prComponent)
        .set({ ...dto, updatedAt: new Date() })
        .where(eq(prComponent.id, id))
        .returning();
      return row;
    });
  }
}
