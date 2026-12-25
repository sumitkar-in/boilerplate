import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';
import { savedViewsConfig, type SavedViewsConfig } from '../config';
import { TenantDbService } from '../database/tenant-db.service';
import type { TenantContext } from '../tenants/tenant-context';
import { savedView } from './saved-view.schema';
import type { SaveViewDto } from './saved-view.dto';

/** Every query carries the caller's user id: nobody reads or removes another person's view. */
@Injectable()
export class SavedViewsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    @Inject(savedViewsConfig.KEY) private readonly config: SavedViewsConfig,
  ) {}

  private mine(t: TenantContext, viewKey: string) {
    return and(eq(savedView.userId, t.userId), eq(savedView.viewKey, viewKey));
  }

  list(t: TenantContext, viewKey: string) {
    return this.tenantDb.withTenantDb(t, (db) =>
      db
        .select({
          id: savedView.id,
          name: savedView.name,
          state: savedView.state,
        })
        .from(savedView)
        .where(this.mine(t, viewKey))
        .orderBy(asc(savedView.name)),
    );
  }

  /** Saving under a name that exists replaces it. */
  async save(t: TenantContext, dto: SaveViewDto) {
    if (JSON.stringify(dto.state).length > this.config.maxStateChars)
      throw new BadRequestException('This view is too large to save');
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('Name the view');
    return this.tenantDb.withTenantDb(t, async (db) => {
      const [existing] = await db
        .select({ id: savedView.id })
        .from(savedView)
        .where(
          and(
            this.mine(t, dto.viewKey),
            sql`lower(${savedView.name}) = lower(${name})`,
          ),
        );
      if (existing) {
        const [row] = await db
          .update(savedView)
          .set({ name, state: dto.state, updatedAt: new Date() })
          .where(eq(savedView.id, existing.id))
          .returning({
            id: savedView.id,
            name: savedView.name,
            state: savedView.state,
          });
        return row;
      }
      const [{ n }] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(savedView)
        .where(this.mine(t, dto.viewKey));
      if (n >= this.config.maxPerList)
        throw new BadRequestException(
          `At most ${this.config.maxPerList} saved views for one list`,
        );
      const [row] = await db
        .insert(savedView)
        .values({
          userId: t.userId,
          viewKey: dto.viewKey,
          name,
          state: dto.state,
        })
        .returning({
          id: savedView.id,
          name: savedView.name,
          state: savedView.state,
        });
      return row;
    });
  }

  async remove(t: TenantContext, id: string) {
    const rows = await this.tenantDb.withTenantDb(t, (db) =>
      db
        .delete(savedView)
        .where(and(eq(savedView.id, id), eq(savedView.userId, t.userId)))
        .returning({ id: savedView.id }),
    );
    if (!rows.length) throw new NotFoundException('Saved view not found');
    return { id };
  }
}
