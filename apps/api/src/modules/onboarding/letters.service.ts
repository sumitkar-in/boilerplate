import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { PdfService } from '../../core/pdf';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { ProfilesService } from '../people';
import { emptyFields, renderLetter, unknownFields } from './domain/rules';
import type { IssueLetterDto, LetterTemplateDto } from './dto/onboarding.dto';
import {
  onbJourney,
  onbLetter,
  onbLetterTemplate,
} from './entities/onboarding';

const templateList: ListQueryConfig = {
  fields: {
    name: onbLetterTemplate.name,
    kind: onbLetterTemplate.kind,
    createdAt: onbLetterTemplate.createdAt,
  },
  searchFields: ['name'],
  defaultSort: { field: 'createdAt', direction: 'desc' },
};

const letterList: ListQueryConfig = {
  fields: {
    title: onbLetter.title,
    kind: onbLetter.kind,
    status: onbLetter.status,
    issuedAt: onbLetter.issuedAt,
  },
  searchFields: ['title'],
  defaultSort: { field: 'issuedAt', direction: 'desc' },
};

/** Employment letters: templates, issue, acceptance and print. */
@Injectable()
export class LettersService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly employees: EmployeesService,
    private readonly profiles: ProfilesService,
    private readonly pdf: PdfService,
    private readonly clock: TenantClock,
  ) {}

  templates(tenant: TenantContext, query: ListQueryDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(db, onbLetterTemplate, query, templateList),
    );
  }

  async saveTemplate(
    tenant: TenantContext,
    dto: LetterTemplateDto,
    id?: string,
  ) {
    const unknown = unknownFields(dto.body);
    if (unknown.length)
      throw new BadRequestException(`Unknown fields: ${unknown.join(', ')}`);
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      id
        ? db
            .update(onbLetterTemplate)
            .set(dto)
            .where(eq(onbLetterTemplate.id, id))
            .returning()
        : db.insert(onbLetterTemplate).values(dto).returning(),
    );
    assertFound(row, 'Letter template');
    return row;
  }

  async list(tenant: TenantContext, query: ListQueryDto, employeeId?: string) {
    const page = await this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(
        db,
        onbLetter,
        query,
        letterList,
        employeeId ? [eq(onbLetter.employeeId, employeeId)] : [],
      ),
    );
    return this.employees.named(tenant, page);
  }

  /** Fills the template now and keeps the result. */
  async issue(tenant: TenantContext, dto: IssueLetterDto) {
    const employee = await this.employees.findOne(tenant, dto.employeeId);
    const profile = await this.profiles
      .findOne(tenant, dto.employeeId)
      .catch(() => undefined);
    const brand = await this.pdf.brandOf(tenant);
    const today = await this.clock.today(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [template] = await db
        .select()
        .from(onbLetterTemplate)
        .where(eq(onbLetterTemplate.id, dto.templateId));
      assertFound(template, 'Letter template');
      const [journey] = await db
        .select({ joiningDate: onbJourney.joiningDate })
        .from(onbJourney)
        .where(
          and(
            eq(onbJourney.employeeId, dto.employeeId),
            eq(onbJourney.status, 'active'),
          ),
        );
      const joiningDate = journey?.joiningDate ?? profile?.joiningDate;
      const values = {
        'employee.name': employee.name,
        'employee.email': employee.email ?? '',
        'employee.code': profile?.employeeCode ?? '',
        designation: profile?.designation ?? '',
        joiningDate: joiningDate ?? '',
        leavingDate: profile?.leavingDate ?? '',
        details: dto.details?.trim() ?? '',
        today,
        company: brand.name,
      };
      // A letter with a blank in it is worse than none.
      const blank = emptyFields(template.body, values);
      if (blank.length)
        throw new BadRequestException(
          `Nothing is recorded to fill: ${blank.join(', ')}`,
        );
      const [row] = await db
        .insert(onbLetter)
        .values({
          employeeId: dto.employeeId,
          kind: template.kind,
          title: template.name,
          body: renderLetter(template.body, values),
          issuedBy: tenant.userId,
        })
        .returning();
      return row;
    });
  }

  /** Only a letter still waiting can change; `employeeId` limits it to that person's own. */
  private async move(
    tenant: TenantContext,
    id: string,
    patch: Partial<typeof onbLetter.$inferInsert>,
    employeeId?: string,
  ) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const mine = and(
        eq(onbLetter.id, id),
        employeeId ? eq(onbLetter.employeeId, employeeId) : undefined,
      );
      const [row] = await db
        .update(onbLetter)
        .set(patch)
        .where(and(mine, eq(onbLetter.status, 'issued')))
        .returning();
      if (row) return row;
      const [found] = await db.select().from(onbLetter).where(mine);
      assertFound(found, 'Letter');
      throw new ConflictException(`This letter is ${found.status}`);
    });
  }

  withdraw(tenant: TenantContext, id: string) {
    return this.move(tenant, id, { status: 'withdrawn' });
  }

  accept(
    tenant: TenantContext,
    id: string,
    employeeId: string,
    name: string,
    ip: string | undefined,
  ) {
    return this.move(
      tenant,
      id,
      {
        status: 'accepted',
        acceptedName: name,
        acceptedAt: new Date(),
        acceptedIp: ip,
      },
      employeeId,
    );
  }

  async print(
    tenant: TenantContext,
    id: string,
    lang: string | undefined,
    employeeId?: string,
  ) {
    const [letter] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(onbLetter)
        .where(
          and(
            eq(onbLetter.id, id),
            employeeId ? eq(onbLetter.employeeId, employeeId) : undefined,
          ),
        ),
    );
    assertFound(letter, 'Letter');
    const accepted = letter.acceptedAt
      ? `Accepted by ${letter.acceptedName} on ${letter.acceptedAt.toISOString().slice(0, 10)}`
      : undefined;
    return this.pdf.render(tenant, {
      title: letter.title,
      locale: this.pdf.localeFor(lang),
      blocks: [
        ...letter.body
          .split(/\n{2,}/)
          .map((text) => ({ type: 'text' as const, text })),
        { type: 'spacer' },
        { type: 'signature', name: letter.acceptedName },
      ],
      footerNote: accepted,
      fileName: `${letter.kind}-letter`,
    });
  }
}
