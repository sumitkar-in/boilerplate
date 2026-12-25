import {
  Body,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  AllocateDto,
  BalanceQueryDto,
  HolidayDto,
  LeaveRequestQueryDto,
  LeaveSettingsDto,
  LeaveTypeDto,
  UpdateLeaveTypeDto,
} from './dto/leave.dto';
import { LeaveRequestsService } from './requests.service';
import { LeaveSetupService } from './setup.service';

@TenantModuleController('leave')
export class LeaveAdminController {
  constructor(
    private readonly setup: LeaveSetupService,
    private readonly requests: LeaveRequestsService,
  ) {}

  @Get('settings')
  @Permissions('leave:settings:read')
  settings(@CurrentTenant() t: TenantContext) {
    return this.setup.settings(t);
  }

  @Put('settings')
  @Permissions('leave:settings:update')
  updateSettings(
    @CurrentTenant() t: TenantContext,
    @Body() dto: LeaveSettingsDto,
  ) {
    return this.setup.updateSettings(t, dto);
  }

  @Get('holidays')
  @Permissions('leave:holidays:read')
  holidays(@CurrentTenant() t: TenantContext) {
    return this.setup.holidays(t);
  }

  @Post('holidays')
  @Permissions('leave:holidays:create')
  addHoliday(@CurrentTenant() t: TenantContext, @Body() dto: HolidayDto) {
    return this.setup.addHoliday(t, dto);
  }

  @Delete('holidays/:id')
  @Permissions('leave:holidays:delete')
  removeHoliday(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.setup.removeHoliday(t, id);
  }

  @Get('types')
  @Permissions('leave:types:read')
  types(@CurrentTenant() t: TenantContext) {
    return this.setup.types(t);
  }

  @Post('types')
  @Permissions('leave:types:create')
  addType(@CurrentTenant() t: TenantContext, @Body() dto: LeaveTypeDto) {
    return this.setup.addType(t, dto);
  }

  @Patch('types/:id')
  @Permissions('leave:types:update')
  updateType(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLeaveTypeDto,
  ) {
    return this.setup.updateType(t, id, dto);
  }

  @Post('allocations')
  @Permissions('leave:balances:create')
  allocate(@CurrentTenant() t: TenantContext, @Body() dto: AllocateDto) {
    return this.requests.allocate(t, dto);
  }

  @Get('balances/:id')
  @Permissions('leave:balances:read')
  balances(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: BalanceQueryDto,
  ) {
    return this.requests.balances(t, id, q.year);
  }

  @Get('requests')
  @Permissions('leave:requests:read')
  list(@CurrentTenant() t: TenantContext, @Query() q: LeaveRequestQueryDto) {
    return this.requests.list(t, q);
  }
}
