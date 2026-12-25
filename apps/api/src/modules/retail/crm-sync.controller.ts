import { InjectQueue } from '@nestjs/bullmq';
import { Body, Get, HttpCode, Post, Put } from '@nestjs/common';
import { Queue } from 'bullmq';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { CRM_SYNC_JOB, CRM_SYNC_QUEUE } from './cron/crm-sync.types';
import { CrmSyncService } from './crm-sync.service';
import { SaveCrmSyncDto } from './dto/crm-sync.dto';

@TenantModuleController('retail', 'retail/crm-sync')
export class CrmSyncController {
  constructor(
    private readonly sync: CrmSyncService,
    @InjectQueue(CRM_SYNC_QUEUE) private readonly queue: Queue,
  ) {}

  @Get()
  @Permissions('retail:settings:read')
  status(@CurrentTenant() t: TenantContext) {
    return this.sync.status(t);
  }

  @Put()
  @Permissions('retail:settings:update')
  save(@CurrentTenant() t: TenantContext, @Body() dto: SaveCrmSyncDto) {
    return this.sync.save(t, dto);
  }

  @Post('run')
  @HttpCode(202)
  @Permissions('retail:settings:update')
  async run(@CurrentTenant() t: TenantContext) {
    await this.sync.assertOn(t);
    const { tenantId, tenantSlug, schemaName } = t;
    await this.queue.add(
      CRM_SYNC_JOB,
      { tenant: { tenantId, tenantSlug, schemaName } },
      { removeOnComplete: true, removeOnFail: true },
    );
    return { queued: true };
  }
}
