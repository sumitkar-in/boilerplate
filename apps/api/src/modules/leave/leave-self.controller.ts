import { HolidayClaimsService } from './holiday-claims.service';
import {
  Body,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { SharedAccess } from '../../core/common/decorators/shared-access.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  ApplyLeaveDto,
  BalanceQueryDto,
  DecisionDto,
  LeaveRequestQueryDto,
} from './dto/leave.dto';
import { LeaveRequestsService } from './requests.service';

const OWN = "Acts only on the employee linked to the caller's login";
const DECIDER =
  'The service allows only a leave administrator or the reporting manager';

/** Self-service and manager routes: open to every member, narrowed by the service. */
@TenantModuleController('leave')
export class LeaveSelfController {
  constructor(
    private readonly requests: LeaveRequestsService,
    private readonly holidayClaims: HolidayClaimsService,
  ) {}

  @Get('me/optional-holidays')
  @SharedAccess(OWN)
  optionalHolidays(@CurrentTenant() t: TenantContext) {
    return this.holidayClaims.mine(t);
  }

  @Post('me/optional-holidays/:holidayId/claim')
  @SharedAccess(OWN)
  claimHoliday(
    @CurrentTenant() t: TenantContext,
    @Param('holidayId', ParseUUIDPipe) holidayId: string,
  ) {
    return this.holidayClaims.claim(t, holidayId);
  }

  @Post('me/holiday-claims/:id/withdraw')
  @HttpCode(200)
  @SharedAccess(OWN)
  withdrawHoliday(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.holidayClaims.withdraw(t, id);
  }

  @Get('me/balances')
  @SharedAccess(OWN)
  async balances(
    @CurrentTenant() t: TenantContext,
    @Query() q: BalanceQueryDto,
  ) {
    const me = await this.requests.self(t);
    return this.requests.balances(t, me.id, q.year);
  }

  @Get('me/requests')
  @SharedAccess(OWN)
  async mine(
    @CurrentTenant() t: TenantContext,
    @Query() q: LeaveRequestQueryDto,
  ) {
    const me = await this.requests.self(t);
    return this.requests.list(t, q, [me.id]);
  }

  @Post('me/requests')
  @SharedAccess(OWN)
  async apply(@CurrentTenant() t: TenantContext, @Body() dto: ApplyLeaveDto) {
    const me = await this.requests.self(t);
    return this.requests.apply(t, me.id, dto);
  }

  @Get('team/requests')
  @SharedAccess("Lists only the caller's direct reports")
  team(@CurrentTenant() t: TenantContext, @Query() q: LeaveRequestQueryDto) {
    return this.requests.team(t, q);
  }

  @Post('requests/:id/approve')
  @HttpCode(200)
  @SharedAccess(DECIDER)
  approve(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecisionDto,
  ) {
    return this.requests.decide(t, id, 'approve', dto.note);
  }

  @Post('requests/:id/reject')
  @HttpCode(200)
  @SharedAccess(DECIDER)
  reject(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecisionDto,
  ) {
    return this.requests.decide(t, id, 'reject', dto.note);
  }

  @Post('requests/:id/cancel')
  @HttpCode(200)
  @SharedAccess(
    'The service allows only the requester or a leave administrator',
  )
  cancel(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.requests.cancel(t, id);
  }
}
