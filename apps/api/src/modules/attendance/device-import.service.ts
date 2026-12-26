import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, NotFoundException } from '@nestjs/common';
import { Queue } from 'bullmq';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { DeviceIntakeService } from './device-intake.service';
import type { DeviceImportDto } from './dto/device.dto';
import {
  DEVICE_IMPORT_QUEUE,
  type DeviceImportJobData,
} from './jobs/device-import.types';

@Injectable()
export class DeviceImportService {
  constructor(
    @InjectQueue(DEVICE_IMPORT_QUEUE) private readonly queue: Queue,
    private readonly intake: DeviceIntakeService,
  ) {}

  async start(tenant: TenantContext, dto: DeviceImportDto) {
    // Refuse now rather than in the worker, where nobody is waiting for the answer.
    await this.intake.device(tenant, { id: dto.deviceId });
    const { tenantId, tenantSlug, schemaName } = tenant;
    const data: DeviceImportJobData = {
      tenant: { tenantId, tenantSlug, schemaName },
      userId: tenant.userId,
      permissions: [...tenant.permissions],
      deviceId: dto.deviceId,
      log: dto.log,
    };
    const job = await this.queue.add('import', data, {
      removeOnComplete: { age: 86_400 },
      removeOnFail: { age: 86_400 },
    });
    return { jobId: job.id! };
  }

  async status(tenant: TenantContext, jobId: string) {
    const job = await this.queue.getJob(jobId);
    // Job ids run across tenants: someone else's is as good as missing.
    if (
      !job ||
      (job.data as DeviceImportJobData).tenant.tenantId !== tenant.tenantId
    )
      throw new NotFoundException('Import not found');
    const state = await job.getState();
    return {
      state,
      result: (job.returnvalue as object) ?? null,
      error: state === 'failed' ? job.failedReason : null,
    };
  }
}
