import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { and, desc, eq, gte, inArray, lt, lte } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { CaptureService } from './capture.service';
import type { FieldCheckinDto, RangeListDto } from './dto/attendance.dto';
import { hrFieldCheckin } from './entities/capture';
import { hrAttendanceRequest } from './entities/request';
import { AttendanceSettingsService } from './settings.service';

const DAY_MS = 86_400_000;

/** Located check-ins by field staff. Only on approved outdoor duty, only when pressed: nothing follows anyone. */
@Injectable()
export class FieldCheckinsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly settings: AttendanceSettingsService,
    private readonly capture: CaptureService,
    private readonly employees: EmployeesService,
    private readonly clock: TenantClock,
  ) {}

  /** Why a check-in is not possible right now, or null. */
  private async refusal(tenant: TenantContext, employeeId: string) {
    const today = await this.clock.today(tenant);
    const [duty] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ id: hrAttendanceRequest.id })
        .from(hrAttendanceRequest)
        .where(
          and(
            eq(hrAttendanceRequest.employeeId, employeeId),
            eq(hrAttendanceRequest.kind, 'outdoor'),
            eq(hrAttendanceRequest.status, 'approved'),
            lte(hrAttendanceRequest.fromDate, today),
            gte(hrAttendanceRequest.toDate, today),
          ),
        )
        .limit(1),
    );
    if (!duty) return 'duty' as const;
    if (!(await this.settings.get(tenant)).locationCapture)
      return 'off' as const;
    if (!(await this.capture.consented(tenant, employeeId)))
      return 'consent' as const;
    return null;
  }

  /** The caller's own recent check-ins, and whether they may add one. */
  async mine(tenant: TenantContext, employeeId: string) {
    const blocked = await this.refusal(tenant, employeeId);
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrFieldCheckin)
        .where(eq(hrFieldCheckin.employeeId, employeeId))
        .orderBy(desc(hrFieldCheckin.checkedAt))
        .limit(10),
    );
    return { blocked, rows };
  }

  async add(tenant: TenantContext, employeeId: string, dto: FieldCheckinDto) {
    const blocked = await this.refusal(tenant, employeeId);
    if (blocked === 'duty')
      throw new ConflictException('There is no approved outdoor duty today');
    if (blocked)
      throw new BadRequestException(
        'Turn on location capture and share your location first',
      );
    const { duplicateSeconds } = await this.settings.get(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [recent] = await db
        .select({ id: hrFieldCheckin.id })
        .from(hrFieldCheckin)
        .where(
          and(
            eq(hrFieldCheckin.employeeId, employeeId),
            gte(
              hrFieldCheckin.checkedAt,
              new Date(Date.now() - duplicateSeconds * 1000),
            ),
          ),
        )
        .limit(1);
      if (recent) throw new ConflictException('You have just checked in');
      const [row] = await db
        .insert(hrFieldCheckin)
        .values({ ...dto, employeeId })
        .returning();
      return row;
    });
  }

  /** Everyone's, for the few who may see locations. */
  async list(tenant: TenantContext, q: RangeListDto) {
    const { limit = 50, offset = 0 } = q;
    const searched =
      q.search || q.departmentId
        ? await this.employees.matching(tenant, {
            search: q.search,
            departmentId: q.departmentId,
          })
        : null;
    const where = and(
      gte(hrFieldCheckin.checkedAt, new Date(Date.parse(q.from))),
      lt(hrFieldCheckin.checkedAt, new Date(Date.parse(q.to) + DAY_MS)),
      q.employeeId ? eq(hrFieldCheckin.employeeId, q.employeeId) : undefined,
      searched
        ? inArray(
            hrFieldCheckin.employeeId,
            searched.map((p) => p.id),
          )
        : undefined,
    );
    const page = await this.tenantDb.withTenantDb(tenant, async (db) => ({
      rows: await db
        .select()
        .from(hrFieldCheckin)
        .where(where)
        .orderBy(desc(hrFieldCheckin.checkedAt))
        .limit(limit)
        .offset(offset),
      total: await db.$count(hrFieldCheckin, where),
    }));
    const names = await this.employees.namesOf(
      tenant,
      page.rows.map((r) => r.employeeId),
    );
    return {
      rows: page.rows.map((r) => ({
        ...r,
        employeeName: names.get(r.employeeId) ?? '',
      })),
      total: page.total,
      limit,
      offset,
    };
  }
}
