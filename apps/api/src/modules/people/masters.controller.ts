import {
  Body,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  CreateDesignationDto,
  CreateGradeDto,
  UpdateDesignationDto,
  UpdateGradeDto,
} from './dto/masters.dto';
import { MastersService } from './masters.service';

@TenantModuleController('people', 'people')
export class MastersController {
  constructor(private readonly masters: MastersService) {}

  @Get('designations')
  @Permissions('people:profiles:read')
  designations(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
    return this.masters.designations(t, q);
  }

  @Post('designations')
  @Permissions('people:settings:update')
  createDesignation(
    @CurrentTenant() t: TenantContext,
    @Body() dto: CreateDesignationDto,
  ) {
    return this.masters.createDesignation(t, dto);
  }

  @Patch('designations/:id')
  @Permissions('people:settings:update')
  updateDesignation(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDesignationDto,
  ) {
    return this.masters.updateDesignation(t, id, dto);
  }

  @Get('grades')
  @Permissions('people:profiles:read')
  grades(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
    return this.masters.grades(t, q);
  }

  @Post('grades')
  @Permissions('people:settings:update')
  createGrade(@CurrentTenant() t: TenantContext, @Body() dto: CreateGradeDto) {
    return this.masters.createGrade(t, dto);
  }

  @Patch('grades/:id')
  @Permissions('people:settings:update')
  updateGrade(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGradeDto,
  ) {
    return this.masters.updateGrade(t, id, dto);
  }
}
