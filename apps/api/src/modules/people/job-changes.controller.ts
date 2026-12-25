import { EmployeeScopeInterceptor } from './branch-scope';
import {
  Body,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseInterceptors,
} from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  EndSuspensionDto,
  JobChangeDto,
  SuspensionDto,
} from './dto/job-change.dto';
import { JobChangesService } from './job-changes.service';
import { SuspensionsService } from './suspensions.service';

@UseInterceptors(EmployeeScopeInterceptor)
@TenantModuleController('people', 'people/profiles/:employeeId')
export class JobChangesController {
  constructor(
    private readonly jobChanges: JobChangesService,
    private readonly suspensionsService: SuspensionsService,
  ) {}

  @Get('job-changes')
  @Permissions('people:job-changes:read')
  changes(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
  ) {
    return this.jobChanges.list(t, id);
  }

  @Post('job-changes')
  @Permissions('people:job-changes:create')
  addChange(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
    @Body() dto: JobChangeDto,
  ) {
    return this.jobChanges.create(t, id, dto);
  }

  @Delete('job-changes/:recordId')
  @Permissions('people:job-changes:delete')
  cancelChange(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
    @Param('recordId', ParseUUIDPipe) recordId: string,
  ) {
    return this.jobChanges.cancel(t, id, recordId);
  }

  @Get('suspensions')
  @Permissions('people:suspensions:read')
  suspensions(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
  ) {
    return this.suspensionsService.list(t, id);
  }

  @Post('suspensions')
  @Permissions('people:suspensions:create')
  suspend(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
    @Body() dto: SuspensionDto,
  ) {
    return this.suspensionsService.add(t, id, dto);
  }

  @Post('suspensions/:recordId/end')
  @Permissions('people:suspensions:update')
  endSuspension(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
    @Param('recordId', ParseUUIDPipe) recordId: string,
    @Body() dto: EndSuspensionDto,
  ) {
    return this.suspensionsService.end(t, id, recordId, dto.toDate);
  }
}
