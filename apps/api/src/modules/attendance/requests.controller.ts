import { Body, Get, Post } from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { SharedAccess } from '../../core/common/decorators/shared-access.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AttendanceRequestDto } from './dto/attendance.dto';
import { AttendanceRequestsService } from './requests.service';

const OWN = "Acts only on the employee linked to the caller's login";

/** Decisions are made through the shared approvals inbox. */
@TenantModuleController('attendance')
export class RequestsController {
  constructor(private readonly requests: AttendanceRequestsService) {}

  @Get('me/requests')
  @SharedAccess(OWN)
  mine(@CurrentTenant() t: TenantContext) {
    return this.requests.mine(t);
  }

  @Post('me/requests')
  @SharedAccess(OWN)
  apply(@CurrentTenant() t: TenantContext, @Body() dto: AttendanceRequestDto) {
    return this.requests.apply(t, dto);
  }
}
