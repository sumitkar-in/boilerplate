import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { eq, gte, inArray, isNull, lte, or, type SQL } from 'drizzle-orm';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { PeopleScope, RosterService, UserLinksService } from '../people';
import type { AnnouncementDto } from './dto/announcement.dto';
import { hrAnnouncement } from './entities/announcement';

const listConfig: ListQueryConfig = {
  fields: {
    title: hrAnnouncement.title,
    publishOn: hrAnnouncement.publishOn,
  },
  searchFields: ['title'],
  defaultSort: { field: 'publishOn', direction: 'desc' },
};

/** Branch-limited HR may publish to, and change, their own branches only. */
@Injectable()
export class AnnouncementsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly clock: TenantClock,
    private readonly links: UserLinksService,
    private readonly people: RosterService,
    private readonly scope: PeopleScope,
  ) {}

  /** What is showing today, company-wide or for the caller's branch. */
  async mine(tenant: TenantContext, query: ListQueryDto) {
    const { id } = await this.links.self(tenant);
    const branchId = await this.people.branchOf(tenant, id);
    const today = await this.clock.today(tenant);
    return this.page(tenant, query, [
      lte(hrAnnouncement.publishOn, today),
      or(isNull(hrAnnouncement.expireOn), gte(hrAnnouncement.expireOn, today))!,
      or(
        isNull(hrAnnouncement.branchId),
        branchId ? eq(hrAnnouncement.branchId, branchId) : undefined,
      )!,
    ]);
  }

  async all(tenant: TenantContext, query: ListQueryDto) {
    const branches = await this.scope.branches(tenant);
    return this.page(
      tenant,
      query,
      branches ? [inArray(hrAnnouncement.branchId, [...branches])] : [],
    );
  }

  async add(tenant: TenantContext, dto: AnnouncementDto) {
    await this.check(tenant, dto);
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(hrAnnouncement)
        .values({ ...dto, createdBy: tenant.userId })
        .returning(),
    );
    return row;
  }

  async update(tenant: TenantContext, id: string, dto: AnnouncementDto) {
    await this.reachable(tenant, id);
    await this.check(tenant, dto);
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(hrAnnouncement)
        // A field left out is cleared: the form sends the whole announcement.
        .set({
          ...dto,
          expireOn: dto.expireOn ?? null,
          branchId: dto.branchId ?? null,
          updatedAt: new Date(),
        })
        .where(eq(hrAnnouncement.id, id))
        .returning(),
    );
    return row;
  }

  async remove(tenant: TenantContext, id: string) {
    await this.reachable(tenant, id);
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.delete(hrAnnouncement).where(eq(hrAnnouncement.id, id)),
    );
    return { ok: true };
  }

  private page(tenant: TenantContext, query: ListQueryDto, where: SQL[]) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(db, hrAnnouncement, query, listConfig, where),
    );
  }

  private async check(tenant: TenantContext, dto: AnnouncementDto) {
    if (dto.expireOn && dto.expireOn < dto.publishOn)
      throw new BadRequestException('It cannot expire before it is published');
    await this.assertBranch(tenant, dto.branchId);
  }

  private async assertBranch(
    tenant: TenantContext,
    branchId: string | null | undefined,
  ) {
    const branches = await this.scope.branches(tenant);
    if (branches && !(branchId && [...branches].includes(branchId)))
      throw new ForbiddenException('Choose one of your branches');
  }

  private async reachable(tenant: TenantContext, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(hrAnnouncement).where(eq(hrAnnouncement.id, id)),
    );
    assertFound(row, 'Announcement');
    await this.assertBranch(tenant, row.branchId);
  }
}
