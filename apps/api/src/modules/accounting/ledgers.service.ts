import { acCostCentre } from './entities/cost-centre';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { eq, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { AccountNature } from '@boilerplate/contracts';
import { TenantCrudService } from '../../core/common/crud/tenant-crud.service';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { CreateLedgerDto } from './dto/create-ledger.dto';
import type { UpdateLedgerDto } from './dto/update-ledger.dto';
import { assertNatureMatches } from './domain/group-tree';
import { acGroup } from './entities/group';
import { acLedger } from './entities/ledger';
import { acParty } from './entities/party';
import { ledgerUse } from './ledger-use';
import { acVoucherLine } from './entities/voucher';
import { chartRule } from './groups.service';

const PARTY_OWNED =
  'This ledger belongs to a party and is managed with it; change the party instead';

const SYSTEM_LOCKED =
  'System ledgers are managed by the platform and cannot be changed or deleted';

@Injectable()
export class LedgersService extends TenantCrudService<typeof acLedger> {
  constructor(tenantDb: TenantDbService) {
    super(tenantDb, acLedger, 'Ledger', {
      fields: {
        name: acLedger.name,
        code: acLedger.code,
        nature: acLedger.nature,
        groupId: acLedger.groupId,
        isContra: acLedger.isContra,
        isSystem: acLedger.isSystem,
        isActive: acLedger.isActive,
        createdAt: acLedger.createdAt,
      },
      searchFields: ['name', 'code'],
      defaultSort: { field: 'code', direction: 'asc' },
    });
  }

  groupRefs(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ id: acGroup.id, name: acGroup.name, nature: acGroup.nature })
        .from(acGroup),
    );
  }

  async findByCode(tenant: TenantContext, code: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ id: acLedger.id })
        .from(acLedger)
        .where(sql`lower(${acLedger.code}) = lower(${code})`),
    );
    return row;
  }

  override createFromDto(tenant: TenantContext, dto: CreateLedgerDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [group] = await tx
          .select()
          .from(acGroup)
          .where(eq(acGroup.id, dto.groupId));
        if (!group) throw new NotFoundException('Group not found');
        chartRule(() =>
          assertNatureMatches(
            dto.nature,
            group.nature as AccountNature,
            'ledger',
          ),
        );
        const [row] = await tx
          .insert(acLedger)
          .values({
            name: dto.name,
            code: dto.code,
            nature: dto.nature,
            groupId: dto.groupId,
            isContra: dto.isContra ?? false,
            isSystem: false,
            isActive: dto.isActive ?? true,
            description: dto.description,
            gstApplicable: dto.gstApplicable,
            tdsApplicable: dto.tdsApplicable,
            requiresCostCentre: dto.requiresCostCentre,
            requiresBranch: dto.requiresBranch,
            defaultCostCentreId: await this.centreId(
              tx,
              dto.defaultCostCentreId,
            ),
          })
          .returning();
        return row;
      }),
    );
  }

  private async centreId(db: NodePgDatabase, id?: string | null) {
    if (!id) return null;
    const [row] = await db
      .select({ id: acCostCentre.id })
      .from(acCostCentre)
      .where(eq(acCostCentre.id, id));
    return assertFound(row, 'Cost centre').id;
  }

  override updateFromDto(
    tenant: TenantContext,
    id: string,
    dto: UpdateLedgerDto,
  ) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [current] = await tx
          .select()
          .from(acLedger)
          .where(eq(acLedger.id, id))
          .for('update');
        if (!current) throw new NotFoundException('Ledger not found');
        if (current.isSystem) throw new ConflictException(SYSTEM_LOCKED);
        if (await this.ownedByParty(tx, id))
          throw new ConflictException(PARTY_OWNED);
        const nature = (dto.nature ?? current.nature) as AccountNature;
        const groupId = dto.groupId ?? current.groupId;
        const isContra = dto.isContra ?? current.isContra;
        if (
          nature !== current.nature ||
          groupId !== current.groupId ||
          isContra !== current.isContra
        ) {
          // Reclassifying a ledger with postings silently rewrites every past statement.
          const [posted] = await tx
            .select({ id: acVoucherLine.id })
            .from(acVoucherLine)
            .where(eq(acVoucherLine.ledgerId, id))
            .limit(1);
          if (posted) {
            throw new ConflictException(
              'A ledger with postings cannot change its group, nature or contra flag; create a new ledger instead',
            );
          }
        }
        if (current.isActive && dto.isActive === false) {
          const use = await ledgerUse(tx, id);
          if (use)
            throw new ConflictException(
              `This ledger is used by ${use}, so it cannot be switched off`,
            );
        }
        const [group] = await tx
          .select()
          .from(acGroup)
          .where(eq(acGroup.id, groupId));
        if (!group) throw new BadRequestException('Group not found');
        chartRule(() =>
          assertNatureMatches(nature, group.nature as AccountNature, 'ledger'),
        );
        const [row] = await tx
          .update(acLedger)
          .set({
            name: dto.name ?? current.name,
            code: dto.code ?? current.code,
            nature,
            groupId,
            isContra,
            isActive: dto.isActive ?? current.isActive,
            description:
              dto.description === undefined
                ? current.description
                : dto.description || null,
            gstApplicable: dto.gstApplicable ?? current.gstApplicable,
            tdsApplicable: dto.tdsApplicable ?? current.tdsApplicable,
            requiresCostCentre:
              dto.requiresCostCentre ?? current.requiresCostCentre,
            requiresBranch: dto.requiresBranch ?? current.requiresBranch,
            defaultCostCentreId:
              dto.defaultCostCentreId === undefined
                ? current.defaultCostCentreId
                : await this.centreId(tx, dto.defaultCostCentreId),
            updatedAt: new Date(),
          })
          .where(eq(acLedger.id, id))
          .returning();
        return row;
      }),
    );
  }

  override async remove(tenant: TenantContext, id: string) {
    const row = assertFound(await this.getRow(tenant, id), 'Ledger');
    if (row.isSystem) throw new ConflictException(SYSTEM_LOCKED);
    const owned = await this.tenantDb.withTenantDb(tenant, (db) =>
      this.ownedByParty(db, id),
    );
    if (owned) throw new ConflictException(PARTY_OWNED);
    return super.remove(tenant, id);
  }

  /** A party's receivable or payable ledger: its name, code and group follow the party, not direct edits. */
  private async ownedByParty(
    db: Pick<NodePgDatabase, 'select'>,
    ledgerId: string,
  ): Promise<boolean> {
    const [p] = await db
      .select({ id: acParty.id })
      .from(acParty)
      .where(
        or(
          eq(acParty.receivableLedgerId, ledgerId),
          eq(acParty.payableLedgerId, ledgerId),
        ),
      )
      .limit(1);
    return Boolean(p);
  }
}
