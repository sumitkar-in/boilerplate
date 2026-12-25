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
import { BackgroundService } from './background.service';
import { ExperienceDto, NoteDto, QualificationDto } from './dto/background.dto';

@UseInterceptors(EmployeeScopeInterceptor)
@TenantModuleController('people', 'people/profiles/:employeeId')
export class BackgroundController {
  constructor(private readonly background: BackgroundService) {}

  @Get('background')
  @Permissions('people:personal:read')
  get(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
  ) {
    return this.background.get(t, id);
  }

  @Post('qualifications')
  @Permissions('people:personal:create')
  addQualification(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
    @Body() dto: QualificationDto,
  ) {
    return this.background.addQualification(t, id, dto);
  }

  @Delete('qualifications/:recordId')
  @Permissions('people:personal:delete')
  removeQualification(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
    @Param('recordId', ParseUUIDPipe) recordId: string,
  ) {
    return this.background.remove(t, 'qualification', id, recordId);
  }

  @Post('experience')
  @Permissions('people:personal:create')
  addExperience(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
    @Body() dto: ExperienceDto,
  ) {
    return this.background.addExperience(t, id, dto);
  }

  @Delete('experience/:recordId')
  @Permissions('people:personal:delete')
  removeExperience(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
    @Param('recordId', ParseUUIDPipe) recordId: string,
  ) {
    return this.background.remove(t, 'experience', id, recordId);
  }

  @Get('notes')
  @Permissions('people:notes:read')
  notes(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
  ) {
    return this.background.notes(t, id);
  }

  @Post('notes')
  @Permissions('people:notes:create')
  addNote(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
    @Body() dto: NoteDto,
  ) {
    return this.background.addNote(t, id, dto);
  }

  @Delete('notes/:recordId')
  @Permissions('people:notes:delete')
  removeNote(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
    @Param('recordId', ParseUUIDPipe) recordId: string,
  ) {
    return this.background.remove(t, 'note', id, recordId);
  }
}
