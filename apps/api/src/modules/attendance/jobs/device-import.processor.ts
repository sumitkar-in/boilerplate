import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import type { TenantContext } from '../../../core/tenants/tenant-context';
import { DeviceIntakeService } from '../device-intake.service';
import {
  DEVICE_IMPORT_QUEUE,
  type DeviceImportJobData,
} from './device-import.types';

/** Worker only: a month's export is too large to work through inside a request. */
@Processor(DEVICE_IMPORT_QUEUE, { concurrency: 1 })
export class DeviceImportProcessor extends WorkerHost {
  constructor(private readonly intake: DeviceIntakeService) {
    super();
  }

  process(job: Job<DeviceImportJobData>) {
    const { tenant, userId, permissions, deviceId, log } = job.data;
    const context = {
      ...tenant,
      userId,
      permissions: new Set(permissions),
    } as TenantContext;
    return this.intake.ingest(context, { id: deviceId }, log, true);
  }
}
