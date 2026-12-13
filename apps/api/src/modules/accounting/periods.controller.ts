import {
  Body,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  RejectLockRequestDto,
  SetLockApprovalDto,
} from './dto/lock-approval.dto';
import {
  LockPeriodRangeDto,
  UnlockPeriodRangeDto,
} from './dto/period-range.dto';
import { SetPeriodLockDto } from './dto/set-period-lock.dto';
import { LockRequestsService } from './lock-requests.service';
import { PeriodsService } from './periods.service';

@TenantModuleController('accounting', 'accounting/periods')
export class PeriodsController {
  constructor(
    private readonly periods: PeriodsService,
    private readonly requests: LockRequestsService,
  ) {}

  @Get()
  @Permissions('accounting:periods:read')
  @ApiOkResponse({
    description: 'The lock date, the base currency and the lock history.',
  })
  get(@CurrentTenant() tenant: TenantContext, @Query() page: ListQueryDto) {
    return this.periods.get(tenant, page);
  }

  @Post('ranges')
  @Permissions('accounting:periods:update')
  @ApiOkResponse({
    description:
      'Locks every date from the from date to the to date. Ranges may not overlap. Admin only.',
  })
  lockRange(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: LockPeriodRangeDto,
  ) {
    return this.periods.lockRange(tenant, dto);
  }

  @Post('ranges/:id/unlock')
  @HttpCode(200)
  @Permissions('accounting:periods:update')
  @ApiOkResponse({
    description: 'Reopens a locked range. A reason is required. Admin only.',
  })
  unlockRange(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UnlockPeriodRangeDto,
  ) {
    return this.periods.unlockRange(tenant, id, dto.reason);
  }

  @Put('lock')
  @Permissions('accounting:periods:update')
  @ApiOkResponse({
    description:
      'Locks the books through a date, or reopens them. Reopening needs a reason. Admin only.',
  })
  setLock(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: SetPeriodLockDto,
  ) {
    return this.periods.setLock(tenant, dto);
  }

  @Put('approval')
  @Permissions('accounting:periods:update')
  @ApiOkResponse({
    description:
      'Turns second-person approval of lock changes on, or asks to turn it off.',
  })
  setApproval(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: SetLockApprovalDto,
  ) {
    return this.periods.setApproval(tenant, dto.required, dto.reason);
  }

  @Post('requests/:id/approve')
  @HttpCode(200)
  @Permissions('accounting:periods:approve')
  @ApiOkResponse({
    description:
      "Approves another person's lock change request and applies the change.",
  })
  approve(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.requests.approve(tenant, id);
  }

  @Post('requests/:id/reject')
  @HttpCode(200)
  @Permissions('accounting:periods:approve')
  @ApiOkResponse({
    description: "Refuses another person's lock change request, with a note.",
  })
  reject(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectLockRequestDto,
  ) {
    return this.requests.reject(tenant, id, dto.note);
  }

  @Post('requests/:id/cancel')
  @HttpCode(200)
  @Permissions('accounting:periods:update')
  @ApiOkResponse({ description: 'Withdraws your own lock change request.' })
  cancel(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.requests.cancel(tenant, id);
  }
}
