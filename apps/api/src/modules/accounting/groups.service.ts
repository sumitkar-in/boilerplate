import type { StatementSection } from '@boilerplate/contracts';
import { STATEMENT_SECTIONS_PRESET } from './rules/presets/statement-sections-default';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { count, eq } from 'drizzle-orm';
import type { AccountNature } from '@boilerplate/contracts';
import { TenantCrudService } from '../../core/common/crud/tenant-crud.service';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { CreateGroupDto } from './dto/create-group.dto';
import type { UpdateGroupDto } from './dto/update-group.dto';
import {
  ChartRuleError,
  assertNatureMatches,
  wouldCreateCycle,
} from './domain/group-tree';
import { acGroup } from './entities/group';
import { acLedger } from './entities/ledger';

function sectionFor(
  nature: AccountNature,
  section: StatementSection | null | undefined,
) {
  if (
    section &&
    !STATEMENT_SECTIONS_PRESET.data.allowed[nature].includes(section)
  )
    throw new BadRequestException(
      `A ${nature} group cannot be shown under ${section.replace(/_/g, ' ')}`,
    );
  return section || null;
}

/** Turns a pure chart-rule failure into a 400. */
export function chartRule<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof ChartRuleError) throw new BadRequestException(e.message);
    throw e;
  }
}

@Injectable()
export class GroupsService extends TenantCrudService<typeof acGroup> {
  constructor(tenantDb: TenantDbService) {
    super(tenantDb, acGroup, 'Group', {
      fields: {
        name: acGroup.name,
        nature: acGroup.nature,
        parentId: acGroup.parentId,
        createdAt: acGroup.createdAt,
      },
      searchFields: ['name', 'nature'],
      defaultSort: { field: 'name', direction: 'asc' },
    });
  }

  /** Order is presentation only: no balance, total or posting depends on it. */
  reorder(tenant: TenantContext, ids: string[]) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const rows = await tx
          .select({ id: acGroup.id, parentId: acGroup.parentId })
          .from(acGroup)
          .for('update');
        const parentId = rows.find((r) => r.id === ids[0])?.parentId;
        const siblings = rows.filter((r) => r.parentId === parentId);
        if (
          siblings.length !== ids.length ||
          !siblings.every((r) => ids.includes(r.id))
        )
          throw new BadRequestException(
            'List every group under one parent, once each',
          );
        for (const [index, id] of ids.entries())
          await tx
            .update(acGroup)
            .set({ sortOrder: index + 1, updatedAt: new Date() })
            .where(eq(acGroup.id, id));
        return { ids };
      }),
    );
  }

  override createFromDto(tenant: TenantContext, dto: CreateGroupDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        if (dto.parentId) {
          const [parent] = await tx
            .select()
            .from(acGroup)
            .where(eq(acGroup.id, dto.parentId));
          if (!parent) throw new NotFoundException('Parent group not found');
          chartRule(() =>
            assertNatureMatches(
              dto.nature,
              parent.nature as AccountNature,
              'group',
            ),
          );
        }
        const [row] = await tx
          .insert(acGroup)
          .values({
            name: dto.name,
            nature: dto.nature,
            parentId: dto.parentId ?? null,
            schedule: dto.schedule || null,
            statementSection: sectionFor(dto.nature, dto.statementSection),
          })
          .returning();
        return row;
      }),
    );
  }

  override updateFromDto(
    tenant: TenantContext,
    id: string,
    dto: UpdateGroupDto,
  ) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [current] = await tx
          .select()
          .from(acGroup)
          .where(eq(acGroup.id, id))
          .for('update');
        if (!current) throw new NotFoundException('Group not found');
        const nature = (dto.nature ?? current.nature) as AccountNature;
        const parentId =
          dto.parentId === undefined ? current.parentId : dto.parentId;

        if (nature !== current.nature) {
          const [{ n: kids }] = await tx
            .select({ n: count() })
            .from(acGroup)
            .where(eq(acGroup.parentId, id));
          const [{ n: leaves }] = await tx
            .select({ n: count() })
            .from(acLedger)
            .where(eq(acLedger.groupId, id));
          if (kids + leaves > 0) {
            throw new BadRequestException(
              'Move or remove the child groups and ledgers before changing the nature',
            );
          }
        }
        if (parentId) {
          const all = await tx
            .select({
              id: acGroup.id,
              parentId: acGroup.parentId,
              nature: acGroup.nature,
            })
            .from(acGroup);
          const parent = all.find((g) => g.id === parentId);
          if (!parent) throw new NotFoundException('Parent group not found');
          const parentOf = new Map(all.map((g) => [g.id, g.parentId]));
          if (wouldCreateCycle(id, parentId, parentOf)) {
            throw new BadRequestException(
              'A group cannot be moved beneath itself',
            );
          }
          chartRule(() =>
            assertNatureMatches(
              nature,
              parent.nature as AccountNature,
              'group',
            ),
          );
        }
        const [row] = await tx
          .update(acGroup)
          .set({
            name: dto.name ?? current.name,
            nature,
            parentId,
            schedule:
              dto.schedule === undefined
                ? current.schedule
                : dto.schedule || null,
            // A changed nature cannot keep a section of the old one.
            statementSection: sectionFor(
              nature,
              dto.statementSection === undefined
                ? nature === current.nature
                  ? current.statementSection
                  : null
                : dto.statementSection,
            ),
            updatedAt: new Date(),
          })
          .where(eq(acGroup.id, id))
          .returning();
        return row;
      }),
    );
  }
}
