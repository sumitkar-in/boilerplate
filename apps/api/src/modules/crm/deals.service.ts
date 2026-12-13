import { BadRequestException, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gt, lt, ne, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  assertTransition,
  rankBetween,
  WorkflowTransitionError,
} from '../../core/workflow';
import { CrmCrudService } from './crm-crud.service';
import { dealStatusForStage, dealWorkflow } from './crm.workflows';
import type { CreateDealDto } from './dto/create-deal.dto';
import type { MoveDealDto } from './dto/move-deal.dto';
import type { UpdateDealDto } from './dto/update-deal.dto';
import { crmDeal } from './entities/deal';
import { crmStage } from './entities/stage';

type DealRow = typeof crmDeal.$inferSelect;
type DealInput = Omit<
  typeof crmDeal.$inferInsert,
  'rank' | 'status' | 'amountMinor'
> & {
  amountMinor: string;
};

/** Amounts leave the API as strings of minor units (rule M11); bigint never reaches JSON. */
export const dealToApi = (row: DealRow) => ({
  ...row,
  amountMinor: row.amountMinor.toString(),
});

@Injectable()
export class DealsService extends CrmCrudService<typeof crmDeal> {
  constructor(tenantDb: TenantDbService) {
    super(tenantDb, crmDeal, 'Deal', {
      fields: {
        title: crmDeal.title,
        amountMinor: crmDeal.amountMinor,
        expectedClose: crmDeal.expectedClose,
        status: crmDeal.status,
        stageId: crmDeal.stageId,
        pipelineId: crmDeal.pipelineId,
        ownerId: crmDeal.ownerId,
        createdAt: crmDeal.createdAt,
      },
      searchFields: ['title'],
      defaultSort: { field: 'createdAt', direction: 'desc' },
    });
  }

  protected override toApi(row: DealRow) {
    return dealToApi(row);
  }

  private async loadStage(
    db: NodePgDatabase,
    stageId: string,
    pipelineId?: string,
  ) {
    const [stage] = await db
      .select()
      .from(crmStage)
      .where(eq(crmStage.id, stageId))
      .limit(1);
    const found = assertFound(stage, 'Stage');
    if (pipelineId && found.pipelineId !== pipelineId) {
      throw new BadRequestException(
        'Stage does not belong to the deal pipeline',
      );
    }
    return found;
  }

  private async rankAt(
    db: NodePgDatabase,
    stageId: string,
    where: { after?: string; before?: string },
    excludeId?: string,
  ): Promise<string> {
    const rankCol = sql`${crmDeal.rank} COLLATE "C"`;
    const inStage = [
      eq(crmDeal.stageId, stageId),
      ...(excludeId ? [ne(crmDeal.id, excludeId)] : []),
    ];
    const rankOf = async (id: string) => {
      const [row] = await db
        .select({ rank: crmDeal.rank, stageId: crmDeal.stageId })
        .from(crmDeal)
        .where(eq(crmDeal.id, id))
        .limit(1);
      const found = assertFound(row, 'Deal');
      if (found.stageId !== stageId)
        throw new BadRequestException('Neighbour deal is in another stage');
      return found.rank;
    };
    const neighbour = async (op: 'gt' | 'lt', rank: string) => {
      const [row] = await db
        .select({ rank: crmDeal.rank })
        .from(crmDeal)
        .where(
          and(...inStage, op === 'gt' ? gt(rankCol, rank) : lt(rankCol, rank)),
        )
        .orderBy(op === 'gt' ? asc(rankCol) : desc(rankCol))
        .limit(1);
      return row?.rank ?? null;
    };
    let prev: string | null;
    let next: string | null = null;
    if (where.after) {
      prev = await rankOf(where.after);
      next = where.before
        ? await rankOf(where.before)
        : await neighbour('gt', prev);
    } else if (where.before) {
      next = await rankOf(where.before);
      prev = await neighbour('lt', next);
    } else {
      const [last] = await db
        .select({ rank: crmDeal.rank })
        .from(crmDeal)
        .where(and(...inStage))
        .orderBy(desc(rankCol))
        .limit(1);
      prev = last?.rank ?? null;
    }
    // Equal ranks (concurrent inserts) cannot be split: fall back to appending after `prev`.
    if (prev !== null && next !== null && prev >= next) next = null;
    return rankBetween(prev, next);
  }

  /** Inserts a deal at the end of its stage inside the caller's transaction (used by lead conversion too). */
  async insertInTx(tx: NodePgDatabase, input: DealInput): Promise<DealRow> {
    const stage = await this.loadStage(tx, input.stageId, input.pipelineId);
    const rank = await this.rankAt(tx, stage.id, {});
    const [row] = await tx
      .insert(crmDeal)
      .values({
        ...input,
        amountMinor: BigInt(input.amountMinor),
        rank,
        status: dealStatusForStage(stage),
      })
      .returning();
    return row;
  }

  override createFromDto(tenant: TenantContext, dto: CreateDealDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) =>
        dealToApi(
          await this.insertInTx(tx, {
            ...dto,
            amountMinor: dto.amountMinor ?? '0',
          }),
        ),
      ),
    );
  }

  override updateFromDto(
    tenant: TenantContext,
    id: string,
    dto: UpdateDealDto,
  ) {
    const { stageId, pipelineId, amountMinor, ...rest } = dto;
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [current] = await tx
          .select()
          .from(crmDeal)
          .where(eq(crmDeal.id, id))
          .for('update');
        const deal = assertFound(current, 'Deal');
        if (pipelineId && pipelineId !== deal.pipelineId) {
          throw new BadRequestException(
            'A deal cannot change pipeline; create a new deal instead',
          );
        }
        const patch: Partial<typeof crmDeal.$inferInsert> = {
          ...rest,
          updatedAt: new Date(),
        };
        if (amountMinor !== undefined) patch.amountMinor = BigInt(amountMinor);
        if (stageId && stageId !== deal.stageId)
          Object.assign(patch, await this.moveFields(tx, deal, { stageId }));
        const [row] = await tx
          .update(crmDeal)
          .set(patch)
          .where(eq(crmDeal.id, id))
          .returning();
        return dealToApi(row);
      }),
    );
  }

  /** New stage, rank and derived status for a move; enforces the deal status workflow. */
  private async moveFields(
    tx: NodePgDatabase,
    deal: DealRow,
    dto: MoveDealDto,
  ) {
    const stage = await this.loadStage(tx, dto.stageId, deal.pipelineId);
    const status = dealStatusForStage(stage);
    try {
      if (status !== deal.status)
        assertTransition(dealWorkflow, deal.status as 'open', status);
    } catch (e) {
      if (e instanceof WorkflowTransitionError)
        throw new BadRequestException(e.message);
      throw e;
    }
    const rank = await this.rankAt(
      tx,
      stage.id,
      { after: dto.afterId, before: dto.beforeId },
      deal.id,
    );
    return { stageId: stage.id, rank, status };
  }

  move(tenant: TenantContext, id: string, dto: MoveDealDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [current] = await tx
          .select()
          .from(crmDeal)
          .where(eq(crmDeal.id, id))
          .for('update');
        const deal = assertFound(current, 'Deal');
        const fields = await this.moveFields(tx, deal, dto);
        const [row] = await tx
          .update(crmDeal)
          .set({ ...fields, updatedAt: new Date() })
          .where(eq(crmDeal.id, id))
          .returning();
        return dealToApi(row);
      }),
    );
  }
}
