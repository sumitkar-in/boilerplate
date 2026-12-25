import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { PdfService } from '../../core/pdf';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { ProfilesService } from '../people';
import { renderLetter, unknownFields } from './domain/rules';
import type { IssueLetterDto, LetterTemplateDto } from './dto/onboarding.dto';
import { onbLetter, onbLetterTemplate } from './entities/onboarding';

/** Offer, appointment and agreement letters: templates, issue, acceptance and print. */
@Injectable()
export class LettersService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly employees: EmployeesService,
    private readonly profiles: ProfilesService,
    private readonly pdf: PdfService,
    private readonly clock: TenantClock,
  ) {}

  async templates(tenant: TenantContext) {
    return {
      rows: await this.tenantDb.withTenantDb(tenant, (db) =>
        db
          .select()
          .from(onbLetterTemplate)
          .orderBy(desc(onbLetterTemplate.createdAt)),
      ),
    };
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

  async list(tenant: TenantContext, employeeId?: string) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(onbLetter)
        .where(employeeId ? eq(onbLetter.employeeId, employeeId) : undefined)
        .orderBy(desc(onbLetter.issuedAt)),
    );
    const names = await this.employees.namesOf(
      tenant,
      rows.map((r) => r.employeeId),
    );
    return {
      rows: rows.map((r) => ({
        ...r,
        employeeName: names.get(r.employeeId) ?? '',
      })),
    };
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
      if (/\{\{\s*joiningDate/.test(template.body) && !profile?.joiningDate)
        throw new BadRequestException(
          'This letter states a joining date and the profile has none',
        );
      const [row] = await db
        .insert(onbLetter)
        .values({
          employeeId: dto.employeeId,
          kind: template.kind,
          title: template.name,
          body: renderLetter(template.body, {
            'employee.name': employee.name,
            'employee.email': employee.email,
            joiningDate: profile?.joiningDate ?? '',
            today,
            company: brand.name,
          }),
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

  async print(tenant: TenantContext, id: string, employeeId?: string) {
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
      locale: 'en-IN',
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
