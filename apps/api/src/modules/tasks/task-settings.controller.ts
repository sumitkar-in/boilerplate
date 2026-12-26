import { TaskIntakeService } from './task-intake.service';
import { SaveSlaDto } from './dto/sla.dto';
import { TaskFormsService } from './task-forms.service';
import { SaveFormDto, SubmitFormDto } from './dto/form.dto';
import { TaskRequestsService } from './task-requests.service';
import {
  AcceptRequestDto,
  CreateRequestDto,
  DeclineRequestDto,
  QueryRequestsDto,
} from './dto/request.dto';
import type { Response } from 'express';
import { TenantClock } from '../../core/tenants/tenant-clock';
import { TaskExportSchedulesService } from './task-export-schedules.service';
import { CreateExportScheduleDto } from './dto/export-schedule.dto';
import { TaskHintsService } from './task-hints.service';
import { TaskHintsQueryDto } from './dto/hints.dto';
import { TaskWorkloadService } from './task-workload.service';
import { WorkloadQueryDto } from './dto/workload.dto';
import { TaskPlanService } from './task-plan.service';
import { CreateBaselineDto, PlanQueryDto } from './dto/baseline.dto';
import { TaskPortfoliosService } from './task-portfolios.service';
import { SavePortfolioDto } from './dto/portfolio.dto';
import { Roles } from '../../core/common/decorators/roles.decorator';
import { RolesGuard } from '../../core/common/guards/roles.guard';
import { TaskProjectUpdatesService } from './task-project-updates.service';
import { CreateProjectUpdateDto } from './dto/project-update.dto';
import { TaskReportsService } from './task-reports.service';
import { TaskReportQueryDto } from './dto/report.dto';
import { GuestAccess } from '../../core/common/decorators/guest-access.decorator';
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
  Res,
  UseGuards,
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
import {
  SetTaskProjectGroupDto,
  SetTaskProjectMemberDto,
} from './dto/project.dto';
import {
  CreateTaskGroupingDto,
  UpdateTaskGroupingDto,
} from './dto/grouping.dto';
import {
  CreateRecurrenceDto,
  SaveTemplateDto,
  UpdateRecurrenceDto,
  UseTaskTemplateDto,
} from './dto/template.dto';
import { TaskRecurrencesService } from './task-recurrences.service';
import { ScheduleQueryDto } from './dto/schedule.dto';
import { TaskScheduleService } from './task-schedule.service';
import { TaskTemplatesService } from './task-templates.service';
import { TaskGroupingsService } from './task-groupings.service';
import { TaskSharesService } from './task-shares.service';
import { TaskMembersService } from './task-members.service';
import { TaskStatusesService } from './task-statuses.service';
import { TaskRulesService } from './task-rules.service';
import { SaveRuleDto } from './dto/rule.dto';

@TenantModuleController('tasks')
export class TaskSettingsController {
  constructor(
    private readonly statuses: TaskStatusesService,
    private readonly intake: TaskIntakeService,
    private readonly forms: TaskFormsService,
    private readonly requests: TaskRequestsService,
    private readonly exportSchedules: TaskExportSchedulesService,
    private readonly clock: TenantClock,
    private readonly hinter: TaskHintsService,
    private readonly workloads: TaskWorkloadService,
    private readonly plans: TaskPlanService,
    private readonly portfolios: TaskPortfoliosService,
    private readonly updates: TaskProjectUpdatesService,
    private readonly reports: TaskReportsService,
    private readonly rules: TaskRulesService,
    private readonly members: TaskMembersService,
    private readonly shares: TaskSharesService,
    private readonly groupings: TaskGroupingsService,
    private readonly templates: TaskTemplatesService,
    private readonly timeline: TaskScheduleService,
    private readonly recurrences: TaskRecurrencesService,
    private readonly projects: TaskProjectsService,
    private readonly sprints: TaskSprintsService,
    private readonly fields: TaskFieldsService,
  ) {}

  @Get('projects/:id/sla')
  @Permissions('modules:read')
  sla(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.intake.policy(tenant, id);
  }

  @Put('projects/:id/sla')
  @Permissions('modules:update')
  setSla(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveSlaDto,
  ) {
    return this.intake.setPolicy(tenant, id, dto);
  }

  @Get('projects/:id/forms')
  @Permissions('modules:read')
  projectForms(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.forms.ofProject(tenant, id);
  }

  @Post('projects/:id/forms')
  @Permissions('modules:update')
  createForm(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveFormDto,
  ) {
    return this.forms.create(tenant, id, dto);
  }

  @Get('forms')
  @Permissions('modules:read')
  openForms(@CurrentTenant() tenant: TenantContext) {
    return this.forms.open(tenant);
  }

  @Get('forms/:id')
  @Permissions('modules:read')
  viewForm(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.forms.memberView(tenant, id);
  }

  @Post('forms/:id/submit')
  @Permissions('modules:read')
  submitForm(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitFormDto,
  ) {
    return this.forms.submit(tenant, id, dto);
  }

  @Put('forms/:id')
  @Permissions('modules:update')
  updateForm(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveFormDto,
  ) {
    return this.forms.update(tenant, id, dto);
  }

  @Delete('forms/:id')
  @Permissions('modules:update')
  removeForm(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.forms.remove(tenant, id);
  }

  @Post('forms/:id/link')
  @Permissions('modules:update')
  publishForm(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.forms.publish(tenant, id);
  }

  @Delete('forms/:id/link')
  @Permissions('modules:update')
  unpublishForm(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.forms.unpublish(tenant, id);
  }

  @Get('requests')
  @Permissions('modules:read')
  listRequests(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: QueryRequestsDto,
  ) {
    return this.requests.list(tenant, query);
  }

  @Post('requests')
  @Permissions('modules:read')
  createRequest(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: CreateRequestDto,
  ) {
    return this.requests.create(tenant, dto);
  }

  @Post('requests/:id/accept')
  @Permissions('modules:update')
  acceptRequest(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AcceptRequestDto,
  ) {
    return this.requests.accept(tenant, id, dto);
  }

  @Post('requests/:id/decline')
  @Permissions('modules:update')
  declineRequest(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DeclineRequestDto,
  ) {
    return this.requests.decline(tenant, id, dto.note);
  }

  @Get('export-schedules')
  @Permissions('modules:read')
  listExportSchedules(@CurrentTenant() tenant: TenantContext) {
    return this.exportSchedules.list(tenant);
  }

  @Post('export-schedules')
  @Permissions('modules:read')
  async createExportSchedule(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: CreateExportScheduleDto,
  ) {
    return this.exportSchedules.create(
      tenant,
      dto,
      await this.clock.today(tenant),
    );
  }

  @Delete('export-schedules/:id')
  @Permissions('modules:read')
  removeExportSchedule(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.exportSchedules.remove(tenant, id);
  }

  @Get('export-runs/:id/download')
  @Permissions('modules:read')
  async downloadExportRun(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const file = await this.exportSchedules.download(tenant, id);
    res.set({
      'Content-Type':
        file.format === 'json' ? 'application/json' : 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${file.fileName}"`,
      'X-Content-Type-Options': 'nosniff',
    });
    res.send(file.buffer);
  }

  @Get('projects/:id/rules')
  @Permissions('modules:read')
  listRules(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.rules.list(tenant, id);
  }

  @Post('projects/:id/rules')
  @Permissions('modules:update')
  createRule(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveRuleDto,
  ) {
    return this.rules.create(tenant, id, dto);
  }

  @Put('rules/:id')
  @Permissions('modules:update')
  updateRule(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveRuleDto,
  ) {
    return this.rules.update(tenant, id, dto);
  }

  @Delete('rules/:id')
  @Permissions('modules:update')
  removeRule(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.rules.remove(tenant, id);
  }

  @Get('rules/:id/runs')
  @Permissions('modules:read')
  ruleRuns(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.rules.runs(tenant, id);
  }

  @Get('projects/:id/reports')
  @Permissions('modules:read')
  report(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: TaskReportQueryDto,
  ) {
    return this.reports.project(tenant, id, query.days);
  }

  @Get('workload')
  @Roles('owner', 'admin')
  @UseGuards(RolesGuard)
  @Permissions('modules:read')
  workload(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: WorkloadQueryDto,
  ) {
    return this.workloads.read(tenant, query);
  }

  @Get('hints')
  @Permissions('modules:read')
  hints(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: TaskHintsQueryDto,
  ) {
    return this.hinter.hints(tenant, query);
  }

  @Get('portfolios')
  @Permissions('modules:read')
  listPortfolios(@CurrentTenant() tenant: TenantContext) {
    return this.portfolios.list(tenant);
  }

  @Post('portfolios')
  @Roles('owner', 'admin')
  @UseGuards(RolesGuard)
  @Permissions('modules:create')
  createPortfolio(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: SavePortfolioDto,
  ) {
    return this.portfolios.create(tenant, dto);
  }

  @Put('portfolios/:id')
  @Roles('owner', 'admin')
  @UseGuards(RolesGuard)
  @Permissions('modules:update')
  updatePortfolio(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SavePortfolioDto,
  ) {
    return this.portfolios.update(tenant, id, dto);
  }

  @Delete('portfolios/:id')
  @Roles('owner', 'admin')
  @UseGuards(RolesGuard)
  @Permissions('modules:delete')
  removePortfolio(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.portfolios.remove(tenant, id);
  }

  @Get('projects/:id/plan')
  @Permissions('modules:read')
  plan(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: PlanQueryDto,
  ) {
    return this.plans.plan(tenant, id, query.baselineId);
  }

  @Get('projects/:id/baselines')
  @Permissions('modules:read')
  listBaselines(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.plans.baselines(tenant, id);
  }

  @Post('projects/:id/baselines')
  @Permissions('modules:update')
  saveBaseline(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateBaselineDto,
  ) {
    return this.plans.save(tenant, id, dto);
  }

  @Delete('projects/:id/baselines/:baselineId')
  @Permissions('modules:update')
  removeBaseline(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('baselineId', ParseUUIDPipe) baselineId: string,
  ) {
    return this.plans.remove(tenant, id, baselineId);
  }

  @Get('projects/:id/updates')
  @Permissions('modules:read')
  listUpdates(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.updates.list(tenant, id);
  }

  @Post('projects/:id/updates')
  @Permissions('modules:update')
  addUpdate(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateProjectUpdateDto,
  ) {
    return this.updates.create(tenant, id, dto);
  }

  @Get('projects')
  @GuestAccess()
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
  @GuestAccess()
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

  @Get('projects/:id/groups')
  @Permissions('modules:read')
  listProjectGroups(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.members.listGroups(tenant, id);
  }

  @Put('projects/:id/groups')
  @Permissions('modules:update')
  setProjectGroup(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetTaskProjectGroupDto,
  ) {
    return this.members.setGroup(tenant, id, dto);
  }

  @Delete('projects/:id/groups/:groupId')
  @Permissions('modules:update')
  removeProjectGroup(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('groupId', ParseUUIDPipe) groupId: string,
  ) {
    return this.members.removeGroup(tenant, id, groupId);
  }

  @Get('projects/:id/shown')
  @Permissions('modules:read')
  shownHere(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.shares.shownIn(tenant, id);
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

  @Get('templates')
  @Permissions('modules:read')
  listTemplates(@CurrentTenant() tenant: TenantContext) {
    return this.templates.list(tenant);
  }

  @Post(':id/template')
  @Permissions('modules:create')
  saveTaskTemplate(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveTemplateDto,
  ) {
    return this.templates.fromTask(tenant, id, dto.name);
  }

  @Post('projects/:id/template')
  @Permissions('modules:create')
  saveProjectTemplate(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveTemplateDto,
  ) {
    return this.templates.fromProject(tenant, id, dto.name);
  }

  @Post('templates/:id/task')
  @Permissions('modules:create')
  useTaskTemplate(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UseTaskTemplateDto,
  ) {
    return this.templates.createTask(tenant, id, dto.projectId);
  }

  @Post('templates/:id/project')
  @Permissions('modules:create')
  useProjectTemplate(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateTaskProjectDto,
  ) {
    return this.templates.createProject(tenant, id, dto);
  }

  @Delete('templates/:id')
  @Permissions('modules:delete')
  removeTemplate(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.templates.remove(tenant, id);
  }

  @Get('recurrences')
  @Permissions('modules:read')
  listRecurrences(
    @CurrentTenant() tenant: TenantContext,
    @Query('projectId', ParseUUIDPipe) projectId: string,
  ) {
    return this.recurrences.list(tenant, projectId);
  }

  @Post(':id/recurrence')
  @Permissions('modules:create')
  createRecurrence(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateRecurrenceDto,
  ) {
    return this.recurrences.create(tenant, id, dto);
  }

  @Patch('recurrences/:id')
  @Permissions('modules:update')
  updateRecurrence(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRecurrenceDto,
  ) {
    return this.recurrences.setActive(tenant, id, dto.active);
  }

  @Delete('recurrences/:id')
  @Permissions('modules:update')
  removeRecurrence(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.recurrences.remove(tenant, id);
  }

  @Get('schedule')
  @Permissions('modules:read')
  schedule(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ScheduleQueryDto,
  ) {
    return this.timeline.schedule(tenant, query);
  }

  @Get('roadmap')
  @Permissions('modules:read')
  roadmap(@CurrentTenant() tenant: TenantContext) {
    return this.timeline.roadmap(tenant);
  }
}
