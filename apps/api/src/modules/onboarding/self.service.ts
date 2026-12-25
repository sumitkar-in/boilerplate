import { ConflictException, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, or } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { assertFound } from '../../core/common/crud/crud.helpers';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AssetsService } from '../assets';
import { UserLinksService } from '../people';
import {
  onbAcknowledgement,
  onbAssetReceipt,
  onbJourney,
  onbLetter,
  onbPolicy,
  onbTask,
} from './entities/onboarding';
import { JourneysService } from './journeys.service';

/** What the signed-in person can see and do. Who they are comes from their employee link, never from the request. */
@Injectable()
export class SelfService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly links: UserLinksService,
    private readonly assets: AssetsService,
    private readonly journeys: JourneysService,
  ) {}

  private async linked(tenant: TenantContext) {
    return this.links.employeeIdFor(tenant, tenant.userId);
  }

  /** The caller's employee id; refused when their login is not linked to anyone. */
  async me(tenant: TenantContext) {
    const id = await this.linked(tenant);
    if (!id)
      throw new ConflictException(
        'Your login is not linked to an employee record',
      );
    return id;
  }

  /** Tasks assigned to me, and the new-hire tasks of my own onboarding. */
  async tasks(tenant: TenantContext) {
    const employeeId = await this.linked(tenant);
    return {
      linked: !!employeeId,
      rows: await this.tenantDb.withTenantDb(tenant, (db) =>
        db
          .select({
            id: onbTask.id,
            title: onbTask.title,
            kind: onbTask.kind,
            status: onbTask.status,
            dueOn: onbTask.dueOn,
            startsAt: onbTask.startsAt,
          })
          .from(onbTask)
          .innerJoin(onbJourney, eq(onbJourney.id, onbTask.journeyId))
          .where(
            and(
              inArray(onbJourney.status, ['active', 'completed']),
              or(
                eq(onbTask.assigneeUserId, tenant.userId),
                employeeId
                  ? and(
                      eq(onbTask.assignedTo, 'new_hire'),
                      eq(onbJourney.employeeId, employeeId),
                    )
                  : undefined,
              ),
            ),
          )
          .orderBy(asc(onbTask.dueOn), asc(onbTask.sortOrder)),
      ),
    };
  }

  async completeTask(tenant: TenantContext, taskId: string) {
    const employeeId = await this.linked(tenant);
    if (employeeId) await this.assertReallyDone(tenant, taskId, employeeId);
    return this.journeys.updateTask(
      tenant,
      taskId,
      { status: 'done' },
      (task, journey) =>
        task.assigneeUserId === tenant.userId ||
        (task.assignedTo === 'new_hire' && journey.employeeId === employeeId),
    );
  }

  /** A new hire cannot tick off reading or accepting something still waiting for them. */
  private async assertReallyDone(
    tenant: TenantContext,
    taskId: string,
    employeeId: string,
  ) {
    const waiting = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [task] = await db
        .select({ kind: onbTask.kind, assignedTo: onbTask.assignedTo })
        .from(onbTask)
        .innerJoin(onbJourney, eq(onbJourney.id, onbTask.journeyId))
        .where(
          and(eq(onbTask.id, taskId), eq(onbJourney.employeeId, employeeId)),
        );
      if (task?.assignedTo !== 'new_hire') return null;
      if (task.kind === 'letter') {
        const letters = await db
          .select({ status: onbLetter.status })
          .from(onbLetter)
          .where(eq(onbLetter.employeeId, employeeId));
        const accepted =
          letters.some((l) => l.status === 'accepted') &&
          !letters.some((l) => l.status === 'issued');
        return accepted ? null : 'Accept your letters first';
      }
      if (task.kind !== 'policy') return null;
      const [policy] = await db
        .select({ id: onbPolicy.id })
        .from(onbPolicy)
        .leftJoin(
          onbAcknowledgement,
          and(
            eq(onbAcknowledgement.policyId, onbPolicy.id),
            eq(onbAcknowledgement.employeeId, employeeId),
          ),
        )
        .where(
          and(eq(onbPolicy.status, 'published'), isNull(onbAcknowledgement.id)),
        )
        .limit(1);
      return policy ? 'Accept the published policies first' : null;
    });
    if (waiting) throw new ConflictException(waiting);
  }

  async heldAssets(tenant: TenantContext) {
    const employeeId = await this.me(tenant);
    if (!tenant.enabledFeatures.has('assets')) return { rows: [] };
    const held = await this.assets.heldBy(tenant, employeeId);
    const receipts = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(onbAssetReceipt)
        .where(eq(onbAssetReceipt.employeeId, employeeId)),
    );
    const at = new Map(receipts.map((r) => [r.assetId, r.acceptedAt]));
    return {
      rows: held.map((a) => ({ ...a, acceptedAt: at.get(a.id) ?? null })),
    };
  }

  async receiveAsset(tenant: TenantContext, assetId: string, name: string) {
    const { rows } = await this.heldAssets(tenant);
    assertFound(
      rows.find((a) => a.id === assetId),
      'Asset',
    );
    const employeeId = await this.me(tenant);
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(onbAssetReceipt)
        .values({ assetId, employeeId, acceptedName: name })
        .onConflictDoNothing(),
    );
    return { assetId };
  }
}
