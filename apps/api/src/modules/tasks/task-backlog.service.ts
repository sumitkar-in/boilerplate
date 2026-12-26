import { BadRequestException, Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { positionBetween } from './domain/task-rules';
import type { RankTaskDto } from './dto/task-actions.dto';
import { task } from './entities/task';
import { requireTask } from './task-lookups';

/** Puts a task between two others of its project in the backlog. */
@Injectable()
export class TaskBacklogService {
  constructor(private readonly tenantDb: TenantDbService) {}

  rank(tenant: TenantContext, id: string, dto: RankTaskDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const moved = await requireTask(tx, tenant, id, 'edit');
        // One ranking at a time per project, so two moves cannot take the same gap.
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtext(${`task-rank:${moved.projectId}`}))`,
        );
        const rankOf = async (other?: string) => {
          if (!other) return undefined;
          const row = await requireTask(tx, tenant, other);
          if (row.projectId !== moved.projectId || row.id === moved.id)
            throw new BadRequestException(
              'Rank against another task of the same project',
            );
          return row.backlogRank;
        };
        if (!dto.afterId && !dto.beforeId)
          throw new BadRequestException('Say which task to put it next to');
        let above = await rankOf(dto.afterId);
        let below = await rankOf(dto.beforeId);
        let next = positionBetween(above, below);
        // Halving a gap runs out of precision eventually: space the project out and try again.
        if (next === above || next === below) {
          await this.respace(tx, moved.projectId);
          above = await rankOf(dto.afterId);
          below = await rankOf(dto.beforeId);
          next = positionBetween(above, below);
        }
        await tx
          .update(task)
          .set({ backlogRank: next, updatedAt: moved.updatedAt })
          .where(eq(task.id, id));
        return { id };
      }),
    );
  }

  private async respace(tx: NodePgDatabase, projectId: string) {
    await tx.execute(sql`
      with ordered as (
        select id, row_number() over (order by backlog_rank, id) as n
        from ${task} where ${task.projectId} = ${projectId}
      )
      update ${task} set backlog_rank = ordered.n from ordered where ${task.id} = ordered.id
    `);
  }
}
