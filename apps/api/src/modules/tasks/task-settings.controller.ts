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
  CreateTaskCustomFieldDto,
  UpdateTaskCustomFieldDto,
} from './dto/custom-field.dto';
import { CreateTaskProjectDto, UpdateTaskProjectDto } from './dto/project.dto';
import {
  CloseTaskSprintDto,
  CreateTaskSprintDto,
  UpdateTaskSprintDto,
} from './dto/sprint.dto';
import { TaskFieldsService } from './task-fields.service';
import { TaskProjectsService } from './task-projects.service';
import { TaskSprintsService } from './task-sprints.service';

const optionalUuid = new ParseUUIDPipe({ optional: true });

/** Projects, sprints and custom fields, under the same `/tasks` prefix. */
import { CreateTaskStatusDto, UpdateTaskStatusDto } from './dto/status.dto';
import { SetTaskProjectMemberDto } from './dto/project.dto';
import {
  CreateTaskGroupingDto,
  UpdateTaskGroupingDto,
} from './dto/grouping.dto';
import { TaskGroupingsService } from './task-groupings.service';
import { TaskMembersService } from './task-members.service';
import { TaskStatusesService } from './task-statuses.service';

@TenantModuleController('tasks')
export class TaskSettingsController {
  constructor(
    private readonly statuses: TaskStatusesService,
    private readonly members: TaskMembersService,
    private readonly groupings: TaskGroupingsService,
    private readonly projects: TaskProjectsService,
    private readonly sprints: TaskSprintsService,
    private readonly fields: TaskFieldsService,
  ) {}

  @Get('projects')
  @Permissions('modules:read')
  listProjects(@CurrentTenant() tenant: TenantContext) {
    return this.projects.list(tenant);
  }

  @Post('projects')
  @Permissions('modules:update')
  createProject(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: CreateTaskProjectDto,
  ) {
    return this.projects.create(tenant, dto);
  }

  @Patch('projects/:id')
  @Permissions('modules:update')
  updateProject(
    @CurrentTenant() tenant: TenantContext,
    @Param('id') id: string,
    @Body() dto: UpdateTaskProjectDto,
  ) {
    return this.projects.update(tenant, id, dto);
  }

  @Put('projects/:id/archive')
  @Permissions('modules:update')
  archive(@CurrentTenant() tenant: TenantContext, @Param('id') id: string) {
    return this.projects.setArchived(tenant, id, true);
  }

  @Delete('projects/:id/archive')
  @Permissions('modules:update')
  restore(@CurrentTenant() tenant: TenantContext, @Param('id') id: string) {
    return this.projects.setArchived(tenant, id, false);
  }

  @Delete('projects/:id')
  @Permissions('modules:delete')
  removeProject(
    @CurrentTenant() tenant: TenantContext,
    @Param('id') id: string,
  ) {
    return this.projects.remove(tenant, id);
  }

  @Put('projects/:id/star')
  @Permissions('modules:read')
  star(@CurrentTenant() tenant: TenantContext, @Param('id') id: string) {
    return this.projects.setStarred(tenant, id, true);
  }

  @Delete('projects/:id/star')
  @Permissions('modules:read')
  unstar(@CurrentTenant() tenant: TenantContext, @Param('id') id: string) {
    return this.projects.setStarred(tenant, id, false);
  }

  @Get('sprints')
  @Permissions('modules:read')
  listSprints(
    @CurrentTenant() tenant: TenantContext,
    @Query('projectId', optionalUuid) projectId?: string,
  ) {
    return this.sprints.list(tenant, projectId);
  }

  @Post('sprints')
  @Permissions('modules:update')
  createSprint(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: CreateTaskSprintDto,
  ) {
    return this.sprints.create(tenant, dto);
  }

  @Patch('sprints/:id')
  @Permissions('modules:update')
  updateSprint(
    @CurrentTenant() tenant: TenantContext,
    @Param('id') id: string,
    @Body() dto: UpdateTaskSprintDto,
  ) {
    return this.sprints.update(tenant, id, dto);
  }

  @Post('sprints/:id/close')
  @Permissions('modules:update')
  closeSprint(
    @CurrentTenant() tenant: TenantContext,
    @Param('id') id: string,
    @Body() dto: CloseTaskSprintDto,
  ) {
    return this.sprints.close(tenant, id, dto);
  }

  @Get('sprints/:id/burndown')
  @Permissions('modules:read')
  burndown(@CurrentTenant() tenant: TenantContext, @Param('id') id: string) {
    return this.sprints.burndown(tenant, id);
  }

  @Delete('sprints/:id')
  @Permissions('modules:delete')
  removeSprint(
    @CurrentTenant() tenant: TenantContext,
    @Param('id') id: string,
  ) {
    return this.sprints.remove(tenant, id);
  }

  @Get('custom-fields')
  @Permissions('modules:read')
  listFields(
    @CurrentTenant() tenant: TenantContext,
    @Query('projectId', optionalUuid) projectId?: string,
  ) {
    return this.fields.list(tenant, projectId);
  }

  @Post('custom-fields')
  @Permissions('modules:update')
  createField(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: CreateTaskCustomFieldDto,
  ) {
    return this.fields.create(tenant, dto);
  }

  @Patch('custom-fields/:id')
  @Permissions('modules:update')
  updateField(
    @CurrentTenant() tenant: TenantContext,
    @Param('id') id: string,
    @Body() dto: UpdateTaskCustomFieldDto,
  ) {
    return this.fields.update(tenant, id, dto);
  }

  @Delete('custom-fields/:id')
  @Permissions('modules:delete')
  removeField(@CurrentTenant() tenant: TenantContext, @Param('id') id: string) {
    return this.fields.remove(tenant, id);
  }

  @Get('statuses')
  @Permissions('modules:read')
  listStatuses(
    @CurrentTenant() tenant: TenantContext,
    @Query('projectId', ParseUUIDPipe) projectId: string,
  ) {
    return this.statuses.list(tenant, projectId);
  }

  @Post('statuses')
  @Permissions('modules:update')
  createStatus(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: CreateTaskStatusDto,
  ) {
    return this.statuses.create(tenant, dto);
  }

  @Patch('statuses/:id')
  @Permissions('modules:update')
  updateStatus(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTaskStatusDto,
  ) {
    return this.statuses.update(tenant, id, dto);
  }

  @Delete('statuses/:id')
  @Permissions('modules:delete')
  removeStatus(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('moveTo') moveTo?: string,
  ) {
    return this.statuses.remove(tenant, id, moveTo);
  }

  @Get('projects/:id/members')
  @Permissions('modules:read')
  listMembers(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.members.list(tenant, id);
  }

  @Put('projects/:id/members')
  @Permissions('modules:update')
  setMember(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetTaskProjectMemberDto,
  ) {
    return this.members.set(tenant, id, dto);
  }

  @Delete('projects/:id/members/:userId')
  @Permissions('modules:update')
  removeMember(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.members.remove(tenant, id, userId);
  }

  @Get('groupings')
  @Permissions('modules:read')
  listGroupings(
    @CurrentTenant() tenant: TenantContext,
    @Query('projectId', ParseUUIDPipe) projectId: string,
  ) {
    return this.groupings.list(tenant, projectId);
  }

  @Post('groupings')
  @Permissions('modules:update')
  createGrouping(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: CreateTaskGroupingDto,
  ) {
    return this.groupings.create(tenant, dto);
  }

  @Patch('groupings/:id')
  @Permissions('modules:update')
  updateGrouping(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTaskGroupingDto,
  ) {
    return this.groupings.update(tenant, id, dto);
  }

  @Delete('groupings/:id')
  @Permissions('modules:update')
  removeGrouping(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.groupings.remove(tenant, id);
  }
}
