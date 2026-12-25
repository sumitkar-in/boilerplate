import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { and, asc, desc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { IdentifiersService, UserLinksService } from '../people';
import type {
  SaveDeclarationDto,
  VerifyDeclarationDto,
} from './dto/declaration.dto';
import {
  prDeclaration,
  prDeclarationItem,
  prRentPeriod,
} from './entities/declaration';
import { prAssignment } from './entities/payroll';
import { PayrollSettingsService } from './payroll-settings.service';
import { PayrollRulesService } from './rules.service';
import type { TaxReliefRule } from './rules/presets';

/** What payroll takes from a declaration for one month. */
export interface Claims {
  regime: 'new' | 'old' | null;
  items: Map<string, bigint>;
  rent: (month: string) => { rentMinor: bigint; city: string } | undefined;
  previousIncomeMinor: bigint;
  previousTdsMinor: bigint;
}

const out = <T extends object>(row: T) =>
  Object.fromEntries(
    Object.entries(row).map(([k, v]) => [
      k,
      typeof v === 'bigint' ? v.toString() : v,
    ]),
  );

/** Employee tax declarations: the employee states, someone else verifies, payroll reads. */
@Injectable()
export class DeclarationsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly clock: TenantClock,
    private readonly links: UserLinksService,
    private readonly employees: EmployeesService,
    private readonly identifiers: IdentifiersService,
    private readonly settings: PayrollSettingsService,
    private readonly rules: PayrollRulesService,
  ) {}

  /** The signed-in person's declaration, with what can be claimed. */
  async mine(tenant: TenantContext, year?: number) {
    const me = await this.links.self(tenant);
    return this.of(tenant, me.id, year);
  }

  async of(tenant: TenantContext, employeeId: string, asked?: number) {
    const today = await this.clock.today(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const s = await this.settings.read(db);
      const year =
        asked ??
        Number(today.slice(0, 4)) -
          (Number(today.slice(5, 7)) < s.fyStartMonth ? 1 : 0);
      const rule = await this.reliefRule(db, s, year);
      const found = await this.load(db, employeeId, year);
      return {
        employeeId,
        taxYear: year,
        catalogue: rule.items.map(({ code, label, limitMinor }) => ({
          code,
          label,
          limitMinor,
        })),
        status: found?.row.status ?? null,
        regime: found?.row.regime ?? null,
        previousIncomeMinor: String(found?.row.previousIncomeMinor ?? 0n),
        previousTdsMinor: String(found?.row.previousTdsMinor ?? 0n),
        items: found?.items.map(({ declarationId: _, ...i }) => out(i)) ?? [],
        // The landlord's number is kept sealed and is not sent back.
        rent:
          found?.rent.map(({ declarationId: _, landlordPan, ...r }) => ({
            ...out(r),
            hasLandlordPan: !!landlordPan,
          })) ?? [],
      };
    });
  }

  list(tenant: TenantContext, year: number) {
    return this.tenantDb
      .withTenantDb(tenant, (db) =>
        db
          .select()
          .from(prDeclaration)
          .where(eq(prDeclaration.taxYear, year))
          .orderBy(desc(prDeclaration.updatedAt)),
      )
      .then(async (rows) => {
        const names = await this.employees.namesOf(
          tenant,
          rows.map((r) => r.employeeId),
        );
        return rows.map((r) => ({
          ...out(r),
          employeeName: names.get(r.employeeId) ?? '',
        }));
      });
  }

  async saveMine(tenant: TenantContext, dto: SaveDeclarationDto) {
    const me = await this.links.self(tenant);
    const first = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const s = await this.settings.read(db);
      return {
        rule: await this.reliefRule(db, s, dto.year),
        start: s.fyStartMonth,
      };
    });
    const codes = new Set(first.rule.items.map((i) => i.code));
    for (const i of dto.items)
      if (!codes.has(i.code))
        throw new BadRequestException(`Unknown deduction ${i.code}`);
    if (new Set(dto.items.map((i) => i.code)).size !== dto.items.length)
      throw new BadRequestException('Each deduction once');
    this.assertRent(dto, first.start, first.rule);
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const old = await this.load(tx, me.id, dto.year);
        const [pay] = await tx
          .select({ currency: prAssignment.currency })
          .from(prAssignment)
          .where(eq(prAssignment.employeeId, me.id))
          .orderBy(desc(prAssignment.effectiveFrom))
          .limit(1);
        if (!pay)
          throw new ConflictException('Their pay has not been set up yet');
        const { currency } = pay;
        const values = {
          regime: dto.regime ?? null,
          previousIncomeMinor: BigInt(dto.previousIncomeMinor ?? '0'),
          previousTdsMinor: BigInt(dto.previousTdsMinor ?? '0'),
          status: dto.submit ? ('submitted' as const) : ('draft' as const),
          verifiedBy: null,
          verifiedAt: null,
          updatedAt: new Date(),
          currency,
        };
        const [row] = await tx
          .insert(prDeclaration)
          .values({ employeeId: me.id, taxYear: dto.year, ...values })
          .onConflictDoUpdate({
            target: [prDeclaration.employeeId, prDeclaration.taxYear],
            set: values,
          })
          .returning();
        await tx
          .delete(prDeclarationItem)
          .where(eq(prDeclarationItem.declarationId, row.id));
        if (dto.items.length)
          await tx.insert(prDeclarationItem).values(
            dto.items.map((i) => {
              const before = old?.items.find((o) => o.code === i.code);
              const declared = BigInt(i.amountMinor);
              return {
                declarationId: row.id,
                code: i.code,
                declaredMinor: declared,
                currency,
                // An approval stands only for the amount it was given for.
                approvedMinor:
                  before?.declaredMinor === declared
                    ? before.approvedMinor
                    : null,
              };
            }),
          );
        await tx
          .delete(prRentPeriod)
          .where(eq(prRentPeriod.declarationId, row.id));
        if (dto.rent.length)
          await tx.insert(prRentPeriod).values(
            dto.rent.map((r) => ({
              declarationId: row.id,
              fromMonth: r.fromMonth,
              toMonth: r.toMonth,
              monthlyRentMinor: BigInt(r.monthlyRentMinor),
              city: r.city,
              currency,
              landlordPan: r.landlordPan
                ? this.identifiers.seal(
                    tenant,
                    me.id,
                    'landlord_pan',
                    r.landlordPan,
                  )
                : null,
            })),
          );
      }),
    );
    return this.of(tenant, me.id, dto.year);
  }

  async verify(tenant: TenantContext, id: string, dto: VerifyDeclarationDto) {
    const self = await this.links.employeeIdFor(tenant, tenant.userId);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [row] = await tx
          .select()
          .from(prDeclaration)
          .where(eq(prDeclaration.id, id))
          .for('update');
        assertFound(row, 'Declaration');
        if (self && row.employeeId === self)
          throw new ForbiddenException('Nobody verifies their own declaration');
        if (row.status === 'draft')
          throw new ConflictException('It has not been submitted');
        const items = await tx
          .select()
          .from(prDeclarationItem)
          .where(eq(prDeclarationItem.declarationId, id));
        for (const i of dto.items) {
          const held = items.find((x) => x.code === i.code);
          if (!held)
            throw new BadRequestException(`${i.code} was not declared`);
          if (BigInt(i.approvedMinor) > held.declaredMinor)
            throw new BadRequestException(
              `${i.code} cannot be approved above what was declared`,
            );
          await tx
            .update(prDeclarationItem)
            .set({ approvedMinor: BigInt(i.approvedMinor) })
            .where(
              and(
                eq(prDeclarationItem.declarationId, id),
                eq(prDeclarationItem.code, i.code),
              ),
            );
        }
        await tx
          .update(prDeclaration)
          .set({
            status: 'verified',
            verifiedBy: tenant.userId,
            verifiedAt: new Date(),
          })
          .where(eq(prDeclaration.id, id));
        return { ok: true };
      }),
    );
  }

  /**
   * What counts for a payroll month. A draft counts for nothing. From the cut-off month on, only approved amounts
   * do; rent and an earlier employer's figures count once submitted.
   */
  async claims(
    db: NodePgDatabase,
    employeeId: string,
    year: number,
    month: string,
    settings: { fyStartMonth: number; proofCutoffMonth: number | null },
  ): Promise<Claims | undefined> {
    const found = await this.load(db, employeeId, year);
    if (!found) return undefined;
    const { row, items, rent } = found;
    const place = (m: number) => (m - settings.fyStartMonth + 12) % 12;
    const proofsOnly =
      settings.proofCutoffMonth !== null &&
      place(Number(month.slice(5, 7))) >= place(settings.proofCutoffMonth);
    const counts = row.status !== 'draft';
    return {
      // The choice of regime is the employee's even before the rest is submitted.
      regime: row.regime as Claims['regime'],
      items: new Map(
        counts
          ? items.map((i) => [
              i.code,
              proofsOnly || row.status === 'verified'
                ? (i.approvedMinor ?? 0n)
                : i.declaredMinor,
            ])
          : [],
      ),
      rent: (m) => {
        const period =
          counts && rent.find((r) => r.fromMonth <= m && m <= r.toMonth);
        return period
          ? { rentMinor: period.monthlyRentMinor, city: period.city }
          : undefined;
      },
      previousIncomeMinor: counts ? row.previousIncomeMinor : 0n,
      previousTdsMinor: counts ? row.previousTdsMinor : 0n,
    };
  }

  private async load(db: NodePgDatabase, employeeId: string, year: number) {
    const [row] = await db
      .select()
      .from(prDeclaration)
      .where(
        and(
          eq(prDeclaration.employeeId, employeeId),
          eq(prDeclaration.taxYear, year),
        ),
      );
    if (!row) return undefined;
    const items = await db
      .select()
      .from(prDeclarationItem)
      .where(eq(prDeclarationItem.declarationId, row.id));
    const rent = await db
      .select()
      .from(prRentPeriod)
      .where(eq(prRentPeriod.declarationId, row.id))
      .orderBy(asc(prRentPeriod.fromMonth));
    return { row, items, rent };
  }

  private async reliefRule(
    db: NodePgDatabase,
    s: { rulePack: string; fyStartMonth: number; ptState: string },
    year: number,
  ): Promise<TaxReliefRule> {
    // As it stands at the start of the tax year.
    const on = `${year}-${String(s.fyStartMonth).padStart(2, '0')}-28`;
    const { rules } = await this.rules.inForce(db, s.rulePack, on, s.ptState);
    if (!rules.taxReliefs)
      throw new ConflictException(
        'Install the payroll rules first: deductions',
      );
    return rules.taxReliefs;
  }

  private assertRent(
    dto: SaveDeclarationDto,
    start: number,
    rule: TaxReliefRule,
  ) {
    const month = (y: number, m: number) =>
      new Date(Date.UTC(y, m - 1, 1)).toISOString().slice(0, 7);
    const first = month(dto.year, start);
    const last = month(dto.year, start + 11);
    const periods = [...dto.rent].sort((a, b) =>
      a.fromMonth.localeCompare(b.fromMonth),
    );
    let year = 0n;
    for (const [i, r] of periods.entries()) {
      if (r.fromMonth < first || r.toMonth > last || r.toMonth < r.fromMonth)
        throw new BadRequestException(
          'Rent months must be inside the tax year',
        );
      if (i && r.fromMonth <= periods[i - 1].toMonth)
        throw new BadRequestException('Rent periods overlap');
      const count =
        (Number(r.toMonth.slice(0, 4)) - Number(r.fromMonth.slice(0, 4))) * 12 +
        Number(r.toMonth.slice(5)) -
        Number(r.fromMonth.slice(5)) +
        1;
      year += BigInt(r.monthlyRentMinor) * BigInt(count);
    }
    if (
      year > BigInt(rule.hra.landlordPanAboveMinor) &&
      periods.some((r) => !r.landlordPan)
    )
      throw new BadRequestException(
        "This much rent needs the landlord's tax number",
      );
  }
}
