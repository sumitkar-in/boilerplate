import {
  Body,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { LeaveAccrualService } from './accrual.service';
import { EncashDto, LeavePolicyDto } from './dto/policy.dto';
import { LeavePoliciesService } from './policies.service';

@TenantModuleController('leave')
export class LeaveAccrualController {
  constructor(
    private readonly policies: LeavePoliciesService,
    private readonly accrual: LeaveAccrualService,
    private readonly clock: TenantClock,
  ) {}

  @Get('types/:id/policies')
  @Permissions('leave:types:read')
  list(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.policies.list(t, id);
  }

  @Post('types/:id/policies')
  @Permissions('leave:types:create')
  add(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LeavePolicyDto,
  ) {
    return this.policies.add(t, id, dto);
  }

  @Post('encashments')
  @Permissions('leave:balances:create')
  encash(@CurrentTenant() t: TenantContext, @Body() dto: EncashDto) {
    return this.policies.encash(t, dto);
  }

  /** What the nightly job does, on demand. Posting is once per period, so running it again changes nothing. */
  @Post('accruals/run')
  @HttpCode(200)
  @Permissions('leave:balances:create')
  async run(@CurrentTenant() t: TenantContext) {
    return this.accrual.run(t, await this.clock.today(t));
  }
}
