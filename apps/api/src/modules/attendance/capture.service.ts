import { toDataURL } from 'qrcode';
import { ConfigService } from '@nestjs/config';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { and, asc, eq, isNull, lt } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  addressAllowed,
  codeMatches,
  distanceMetres,
  punchCode,
} from './domain/capture';
import type { GeofenceDto, SelfPunchDto } from './dto/attendance.dto';
import { hrAttendanceSettings } from './entities/attendance';
import {
  hrFieldCheckin,
  hrGeofence,
  hrLocationConsent,
  hrPunchLocation,
} from './entities/capture';
import { AttendanceSettingsService } from './settings.service';

export type PunchPlace = {
  latitude: number;
  longitude: number;
  geofenceId: string | null;
};
const DAY_MS = 86_400_000;

/** The rules a person's own punch has to pass, and what may be remembered about where it was made. */
@Injectable()
export class CaptureService {
  constructor(
    private readonly config: ConfigService,
    private readonly tenantDb: TenantDbService,
    private readonly settings: AttendanceSettingsService,
  ) {}

  /** Returns where the punch was made if that may be kept, or null. */
  async check(
    tenant: TenantContext,
    employeeId: string,
    dto: SelfPunchDto,
    address: string,
  ): Promise<PunchPlace | null> {
    const rules = await this.settings.get(tenant);
    if (!addressAllowed(address, rules.allowedIps))
      throw new ForbiddenException('Punching is not allowed from this network');
    if (dto.source === 'qr') {
      const secret = await this.secret(tenant);
      if (!codeMatches(dto.code ?? '', secret, Date.now(), rules.codeSeconds))
        throw new ForbiddenException('That code is wrong or has expired');
    }
    const given =
      dto.latitude !== undefined && dto.longitude !== undefined
        ? { latitude: dto.latitude, longitude: dto.longitude }
        : null;
    // Without the company switch and the person's consent, a location is neither used nor kept.
    const usable =
      given &&
      rules.locationCapture &&
      (await this.consented(tenant, employeeId))
        ? given
        : null;
    const fences = await this.fences(tenant);
    const inside = usable
      ? fences.find(
          (f) => f.isActive && distanceMetres(f, usable) <= f.radiusMetres,
        )
      : undefined;
    // A valid door code already places the person there, so declining to share a location does not stop them.
    if (
      rules.locationCapture &&
      rules.geofenceRequired &&
      !inside &&
      dto.source !== 'qr'
    )
      throw new ForbiddenException(
        'Punch from a work location with location sharing on, or ask for a correction',
      );
    return usable && { ...usable, geofenceId: inside?.id ?? null };
  }

  async currentCode(tenant: TenantContext) {
    const { codeSeconds } = await this.settings.get(tenant);
    const step = Math.floor(Date.now() / (codeSeconds * 1000));
    const code = punchCode(await this.secret(tenant), step);
    // Scanned with a phone camera it opens the punch page. The code rides in the fragment, which no server logs.
    const web = this.config.get<string>('WEB_URL');
    return {
      code,
      validForSeconds: codeSeconds,
      qr: web
        ? await toDataURL(
            `${web.replace(/\/$/, '')}/attendance/mine#punch=${code}`,
            { margin: 1, width: 280 },
          )
        : null,
    };
  }

  fences(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(hrGeofence).orderBy(asc(hrGeofence.name)),
    );
  }

  addFence(tenant: TenantContext, dto: GeofenceDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db.insert(hrGeofence).values(dto).returning();
      return row;
    });
  }

  async consented(tenant: TenantContext, employeeId: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ id: hrLocationConsent.id })
        .from(hrLocationConsent)
        .where(this.live(employeeId)),
    );
    return !!row;
  }

  async setConsent(tenant: TenantContext, employeeId: string, agree: boolean) {
    if (agree && !(await this.settings.get(tenant)).locationCapture)
      throw new BadRequestException('Location capture is not turned on');
    await this.tenantDb.withTenantDb(tenant, async (db) => {
      if (agree)
        await db
          .insert(hrLocationConsent)
          .values({ employeeId })
          .onConflictDoNothing();
      else
        await db
          .update(hrLocationConsent)
          .set({ withdrawnAt: new Date() })
          .where(this.live(employeeId));
    });
    return { consented: agree };
  }

  /** Drops locations older than the retention period. */
  async purge(tenant: Pick<TenantContext, 'schemaName'>) {
    const { locationRetentionDays } = await this.settings.get(tenant);
    const before = new Date(Date.now() - locationRetentionDays * DAY_MS);
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.delete(hrPunchLocation).where(lt(hrPunchLocation.createdAt, before)),
    );
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.delete(hrFieldCheckin).where(lt(hrFieldCheckin.checkedAt, before)),
    );
  }

  private live(employeeId: string) {
    return and(
      eq(hrLocationConsent.employeeId, employeeId),
      isNull(hrLocationConsent.withdrawnAt),
    );
  }

  private async secret(tenant: TenantContext) {
    await this.settings.get(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await db
        .update(hrAttendanceSettings)
        .set({ codeSecret: randomBytes(32).toString('hex') })
        .where(isNull(hrAttendanceSettings.codeSecret));
      const [row] = await db
        .select({ secret: hrAttendanceSettings.codeSecret })
        .from(hrAttendanceSettings);
      return row.secret!;
    });
  }
}
