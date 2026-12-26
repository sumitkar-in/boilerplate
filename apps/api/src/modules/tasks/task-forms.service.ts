import { TaskIntakeService } from './task-intake.service';
import {
  TASK_FORM_LIMITS,
  TASKS_FEATURE_KEY,
  type TaskForm,
  type TaskFormView,
} from '@boilerplate/contracts';
import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, count, eq, isNotNull, isNull } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { createHash, randomBytes } from 'node:crypto';
import { taskFormLimits } from '../../core/config/task-form.config';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { FeatureFlagsService } from '../../core/feature-flags/feature-flags.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { TenantsService } from '../../core/tenants/tenants.service';
import type {
  SaveFormDto,
  SubmitFormDto,
  SubmitPublicFormDto,
} from './dto/form.dto';
import { taskProject } from './entities/task-project';
import { taskRequest } from './entities/task-request';
import { taskRequestForm } from './entities/task-request-form';
import { requireProject } from './task-lookups';
import { TaskPeopleService } from './task-people.service';

type Row = typeof taskRequestForm.$inferSelect;

const TOKEN_BYTES = 32;
const hash = (token: string) =>
  createHash('sha256').update(token).digest('hex');
/** One answer for every refusal, so a link tells a stranger nothing. */
const gone = () => new NotFoundException('This form is not available');

const view = ({ name, intro, questions }: Row): TaskFormView => ({
  name,
  intro,
  questions,
});
const present = (row: Row): TaskForm => ({
  ...view(row),
  id: row.id,
  projectId: row.projectId,
  enabled: row.enabled,
  hasPublicLink: !!row.tokenHash,
});

/** The details of a request: what was written, then each answered question. */
function compose(form: Row, dto: SubmitFormDto) {
  const answers = form.questions.map((question, i) => {
    const answer = dto.answers?.[i]?.trim() ?? '';
    if (question.required && !answer)
      throw new BadRequestException(`Please answer: ${question.label}`);
    return answer && `**${question.label}**\n${answer}`;
  });
  return [dto.details?.trim(), ...answers].filter(Boolean).join('\n\n');
}

@Injectable()
export class TaskFormsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly tenants: TenantsService,
    private readonly features: FeatureFlagsService,
    private readonly people: TaskPeopleService,
    private readonly intake: TaskIntakeService,
  ) {}

  ofProject(tenant: TenantContext, projectId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireProject(db, tenant, projectId, 'manage');
      const rows = await db
        .select()
        .from(taskRequestForm)
        .where(eq(taskRequestForm.projectId, projectId))
        .orderBy(asc(taskRequestForm.name));
      return rows.map(present);
    });
  }

  /** The forms any member may fill in. A form is how work reaches a project they cannot see. */
  open(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ id: taskRequestForm.id, name: taskRequestForm.name })
        .from(taskRequestForm)
        .innerJoin(taskProject, eq(taskProject.id, taskRequestForm.projectId))
        .where(
          and(
            eq(taskRequestForm.enabled, true),
            isNull(taskProject.archivedAt),
          ),
        )
        .orderBy(asc(taskRequestForm.name)),
    );
  }

  create(tenant: TenantContext, projectId: string, dto: SaveFormDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireProject(db, tenant, projectId, 'manage');
      const [{ kept }] = await db
        .select({ kept: count() })
        .from(taskRequestForm)
        .where(eq(taskRequestForm.projectId, projectId));
      if (kept >= TASK_FORM_LIMITS.perProject)
        throw new ConflictException('This project has enough forms');
      const [row] = await db
        .insert(taskRequestForm)
        .values({ ...dto, projectId, createdBy: tenant.userId })
        .returning();
      return present(row);
    });
  }

  update(tenant: TenantContext, id: string, dto: SaveFormDto) {
    return this.managed(tenant, id, async (db) => {
      const [row] = await db
        .update(taskRequestForm)
        .set(dto)
        .where(eq(taskRequestForm.id, id))
        .returning();
      return present(row);
    });
  }

  remove(tenant: TenantContext, id: string) {
    return this.managed(tenant, id, async (db) => {
      await db.delete(taskRequestForm).where(eq(taskRequestForm.id, id));
      return { id };
    });
  }

  /** A new secret link, replacing any earlier one. It is shown this once. */
  publish(tenant: TenantContext, id: string) {
    const token = randomBytes(TOKEN_BYTES).toString('base64url');
    return this.managed(tenant, id, async (db) => {
      await db
        .update(taskRequestForm)
        .set({ tokenHash: hash(token) })
        .where(eq(taskRequestForm.id, id));
      // After the #, the secret is not sent with the page request or as a referrer.
      return { path: `/forms/${tenant.tenantSlug}#${token}` };
    });
  }

  unpublish(tenant: TenantContext, id: string) {
    return this.managed(tenant, id, async (db) => {
      await db
        .update(taskRequestForm)
        .set({ tokenHash: null })
        .where(eq(taskRequestForm.id, id));
      return { id };
    });
  }

  memberView(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) =>
      view(await this.fillable(db, eq(taskRequestForm.id, id))),
    );
  }

  submit(tenant: TenantContext, id: string, dto: SubmitFormDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const form = await this.fillable(db, eq(taskRequestForm.id, id));
      const email = await this.people.userEmail(tenant.userId);
      return this.record(db, tenant, form, dto, {
        requesterUserId: tenant.userId,
        requesterName: email ?? tenant.userId,
      });
    });
  }

  async publicView(slug: string, token: string) {
    const tenant = await this.publicTenant(slug);
    return this.tenantDb.withTenantDb(tenant, async (db) =>
      view(await this.fillable(db, this.byToken(token))),
    );
  }

  async publicSubmit(slug: string, { token, ...dto }: SubmitPublicFormDto) {
    const tenant = await this.publicTenant(slug);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const form = await this.fillable(tx, this.byToken(token), true);
        const [{ waiting }] = await tx
          .select({ waiting: count() })
          .from(taskRequest)
          .where(
            and(
              eq(taskRequest.formId, form.id),
              eq(taskRequest.status, 'new'),
              isNull(taskRequest.requesterUserId),
            ),
          );
        if (waiting >= taskFormLimits().pending)
          throw new HttpException(
            'This form is not taking more requests for now',
            HttpStatus.TOO_MANY_REQUESTS,
          );
        await this.record(tx, tenant, form, dto, {
          requesterName: `${dto.name} (${dto.email})`,
        });
        // Nothing about the workspace goes back to a stranger.
        return { received: true };
      }),
    );
  }

  private byToken(token: string) {
    return and(
      isNotNull(taskRequestForm.tokenHash),
      eq(taskRequestForm.tokenHash, hash(token)),
    )!;
  }

  private async publicTenant(slug: string) {
    const found = await this.tenants.findBySlug(slug);
    if (
      !found ||
      found.status !== 'active' ||
      !(await this.features.isEnabled(found.id, TASKS_FEATURE_KEY))
    )
      throw gone();
    return {
      tenantId: found.id,
      tenantSlug: found.slug,
      schemaName: found.schemaName,
    } as TenantContext;
  }

  private async fillable(
    db: NodePgDatabase,
    where: ReturnType<typeof eq>,
    lock = false,
  ) {
    const query = db
      .select({ form: taskRequestForm })
      .from(taskRequestForm)
      .innerJoin(taskProject, eq(taskProject.id, taskRequestForm.projectId))
      .where(
        and(
          where,
          eq(taskRequestForm.enabled, true),
          isNull(taskProject.archivedAt),
        ),
      );
    const [row] = await (lock
      ? query.for('update', { of: taskRequestForm })
      : query);
    if (!row) throw gone();
    return row.form;
  }

  private record(
    db: NodePgDatabase,
    tenant: TenantContext,
    form: Row,
    dto: SubmitFormDto,
    from: { requesterUserId?: string; requesterName: string },
  ) {
    return this.intake.add(db, tenant, {
      ...from,
      projectId: form.projectId,
      formId: form.id,
      title: dto.title,
      details: compose(form, dto),
    });
  }

  private managed<T>(
    tenant: TenantContext,
    id: string,
    act: (db: NodePgDatabase) => Promise<T>,
  ) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [form] = await db
        .select({ projectId: taskRequestForm.projectId })
        .from(taskRequestForm)
        .where(eq(taskRequestForm.id, id));
      if (!form) throw new NotFoundException('Form not found');
      await requireProject(db, tenant, form.projectId, 'manage');
      return act(db);
    });
  }
}
