import { Injectable } from '@nestjs/common';
import { asc, eq, sql } from 'drizzle-orm';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { CrmCrudService } from './crm-crud.service';
import { dealToApi } from './deals.service';
import { crmDeal } from './entities/deal';
import { crmPipeline } from './entities/pipeline';
import { crmStage } from './entities/stage';

const BOARD_DEAL_LIMIT = 2000;

@Injectable()
export class PipelinesService extends CrmCrudService<typeof crmPipeline> {
  constructor(tenantDb: TenantDbService) {
    super(tenantDb, crmPipeline, 'Pipeline', {
      fields: {
        name: crmPipeline.name,
        isDefault: crmPipeline.isDefault,
        createdAt: crmPipeline.createdAt,
      },
      searchFields: ['name'],
      defaultSort: { field: 'createdAt', direction: 'desc' },
    });
  }

  /** Kanban board: stages in order, each with its deals (by rank) and per-currency totals. */
  board(tenant: TenantContext, pipelineId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [pipeline] = await db
        .select()
        .from(crmPipeline)
        .where(eq(crmPipeline.id, pipelineId))
        .limit(1);
      assertFound(pipeline, 'Pipeline');
      const stages = await db
        .select()
        .from(crmStage)
        .where(eq(crmStage.pipelineId, pipelineId))
        .orderBy(asc(crmStage.position), asc(crmStage.createdAt));
      const deals = await db
        .select()
        .from(crmDeal)
        .where(eq(crmDeal.pipelineId, pipelineId))
        .orderBy(asc(crmDeal.stageId), asc(sql`${crmDeal.rank} COLLATE "C"`))
        .limit(BOARD_DEAL_LIMIT);
      const totals = await db
        .select({
          stageId: crmDeal.stageId,
          currency: crmDeal.currency,
          minor: sql<string>`sum(${crmDeal.amountMinor})::text`,
        })
        .from(crmDeal)
        .where(eq(crmDeal.pipelineId, pipelineId))
        .groupBy(crmDeal.stageId, crmDeal.currency);
      return {
        pipeline,
        stages: stages.map((stage) => ({
          ...stage,
          deals: deals.filter((d) => d.stageId === stage.id).map(dealToApi),
          totals: totals
            .filter((t) => t.stageId === stage.id)
            .map((t) => ({ currency: t.currency, minor: t.minor })),
        })),
      };
    });
  }
}
