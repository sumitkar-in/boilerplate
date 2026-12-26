import { ConflictException, Injectable } from '@nestjs/common';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { DevicesService } from './devices.service';
import {
  holderOf,
  parseDeviceLog,
  readId,
  readInstant,
} from './domain/device-log';
import { hrDevice, hrDeviceEnrolment, hrDeviceRead } from './entities/device';
import { PunchesService } from './punches.service';
import { AttendanceSettingsService } from './settings.service';

const INSERT_BATCH = 500;
const REPORTED_BAD_LINES = 20;

/** Turns a terminal's log into punches. Sending or uploading the same reads again adds nothing. */
@Injectable()
export class DeviceIntakeService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly devices: DevicesService,
    private readonly punches: PunchesService,
    private readonly settings: AttendanceSettingsService,
  ) {}

  /** Checked before accepting anything: capture is on and the device is one the caller may act for. */
  async device(
    tenant: TenantContext,
    key: { id: string } | { serial: string },
  ) {
    if (!(await this.settings.get(tenant)).deviceCapture)
      throw new ConflictException(
        'Turn on device attendance in the capture settings first',
      );
    const device = await this.devices.find(tenant, key);
    if (!device.isActive)
      throw new ConflictException('This device is switched off');
    return device;
  }

  async ingest(
    tenant: TenantContext,
    key: { id: string } | { serial: string },
    log: string,
    heading = false,
  ) {
    const device = await this.device(tenant, key);
    const { reads, badLines } = parseDeviceLog(log, { heading });
    const rows = reads.map((r) => ({
      deviceId: device.id,
      deviceUser: r.deviceUser,
      punchedAt: readInstant(r.local, device.timeZone),
      localDate: r.local.slice(0, 10),
      externalId: readId(device.serial, r),
    }));
    let received = 0;
    await this.tenantDb.withTenantDb(tenant, async (db) => {
      for (let i = 0; i < rows.length; i += INSERT_BATCH)
        received += (
          await db
            .insert(hrDeviceRead)
            .values(rows.slice(i, i + INSERT_BATCH))
            .onConflictDoNothing()
            .returning({ id: hrDeviceRead.id })
        ).length;
      await db
        .update(hrDevice)
        .set({ lastSeenAt: new Date() })
        .where(eq(hrDevice.id, device.id));
    });
    const applied = await this.apply(tenant, device.id);
    return {
      read: reads.length,
      received,
      ...applied,
      badLines: badLines.slice(0, REPORTED_BAD_LINES),
    };
  }

  /** Punches everything waiting on a device whose number now means someone. Locked months stay waiting. */
  async apply(tenant: TenantContext, deviceId: string) {
    const [waiting, enrolments] = await this.tenantDb.withTenantDb(
      tenant,
      async (db) => [
        await db
          .select()
          .from(hrDeviceRead)
          .where(
            and(
              eq(hrDeviceRead.deviceId, deviceId),
              isNull(hrDeviceRead.appliedAt),
            ),
          ),
        await db.select().from(hrDeviceEnrolment),
      ],
    );
    const matched = waiting.flatMap((r) => {
      const employeeId = holderOf(
        enrolments,
        deviceId,
        r.deviceUser,
        r.localDate,
      );
      return employeeId
        ? [
            {
              readId: r.id,
              employeeId,
              punchedAt: r.punchedAt,
              externalId: r.externalId,
            },
          ]
        : [];
    });
    const { added, open } = await this.punches.fromDevice(tenant, matched);
    const done = open.map((p) => p.readId);
    await this.tenantDb.withTenantDb(tenant, async (db) => {
      for (let i = 0; i < done.length; i += INSERT_BATCH)
        await db
          .update(hrDeviceRead)
          .set({ appliedAt: new Date() })
          .where(inArray(hrDeviceRead.id, done.slice(i, i + INSERT_BATCH)));
    });
    return {
      added,
      unmatched: waiting.length - matched.length,
      locked: matched.length - open.length,
    };
  }
}
