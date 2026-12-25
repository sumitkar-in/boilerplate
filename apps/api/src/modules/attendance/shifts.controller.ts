import {
  Body,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { SharedAccess } from '../../core/common/decorators/shared-access.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { UserLinksService } from '../people';
import {
  AssignShiftDto,
  ShiftDateDto,
  ShiftDto,
  UpdateShiftDto,
} from './dto/shift.dto';
import { ShiftsService } from './shifts.service';

@TenantModuleController('attendance')
export class ShiftsController {
  constructor(
    private readonly shifts: ShiftsService,
    private readonly links: UserLinksService,
  ) {}

  @Get('shifts')
  @Permissions('attendance:shifts:read')
  list(@CurrentTenant() t: TenantContext) {
    return this.shifts.list(t);
  }

  @Post('shifts')
  @Permissions('attendance:shifts:create')
  add(@CurrentTenant() t: TenantContext, @Body() dto: ShiftDto) {
    return this.shifts.add(t, dto);
  }

  @Patch('shifts/:id')
  @Permissions('attendance:shifts:update')
  update(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateShiftDto,
  ) {
    return this.shifts.update(t, id, dto);
  }

  @Get('shift-assignments')
  @Permissions('attendance:assignments:read')
  assignments(@CurrentTenant() t: TenantContext) {
    return this.shifts.assignments(t);
  }

  @Post('shift-assignments')
  @Permissions('attendance:assignments:create')
  assign(@CurrentTenant() t: TenantContext, @Body() dto: AssignShiftDto) {
    return this.shifts.assign(t, dto);
  }

  @Delete('shift-assignments/:id')
  @Permissions('attendance:assignments:delete')
  unassign(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.shifts.unassign(t, id);
  }

  @Get('employees/:id/shift')
  @Permissions('attendance:assignments:read')
  shiftOf(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: ShiftDateDto,
  ) {
    return this.shifts.shiftFor(t, id, q.date);
  }

  @Get('me/shift')
  @SharedAccess("Acts only on the employee linked to the caller's login")
  async myShift(@CurrentTenant() t: TenantContext, @Query() q: ShiftDateDto) {
    const me = await this.links.self(t);
    return this.shifts.shiftFor(t, me.id, q.date);
  }
}
