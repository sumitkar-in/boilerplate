import {
  Body,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { SharedAccess } from '../../core/common/decorators/shared-access.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { UserLinksService } from '../people';
import {
  GoalChangesDto,
  GoalProgressDto,
  NewGoalDto,
  NewGoalForDto,
} from './dto/goal.dto';
import { GoalsService } from './goals.service';
import { NeedsPeopleGuard } from './needs-people.guard';

const OWN = "The caller's own goals, or those of people below them";

/** The employee's and the manager's side; who may touch a goal is checked against the reporting line. */
@TenantModuleController('performance', 'performance/me')
@UseGuards(NeedsPeopleGuard)
export class MyGoalsController {
  constructor(
    private readonly goals: GoalsService,
    private readonly links: UserLinksService,
  ) {}

  @Get('goals')
  @SharedAccess(OWN)
  mine(@CurrentTenant() t: TenantContext) {
    return this.goals.mine(t);
  }

  @Post('goals')
  @SharedAccess(OWN)
  async add(@CurrentTenant() t: TenantContext, @Body() dto: NewGoalDto) {
    return this.goals.add(t, (await this.links.self(t)).id, dto, 'own');
  }

  @Get('team-goals')
  @SharedAccess(OWN)
  team(@CurrentTenant() t: TenantContext) {
    return this.goals.team(t);
  }

  @Post('team-goals')
  @SharedAccess(OWN)
  addForReport(
    @CurrentTenant() t: TenantContext,
    @Body() { employeeId, ...dto }: NewGoalForDto,
  ) {
    return this.goals.add(t, employeeId, dto, 'own');
  }

  @Put('goals/:id')
  @SharedAccess(OWN)
  update(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GoalChangesDto,
  ) {
    return this.goals.update(t, id, dto, 'own');
  }

  @Get('goals/:id/progress')
  @SharedAccess(OWN)
  history(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.goals.history(t, id, 'own');
  }

  @Post('goals/:id/progress')
  @SharedAccess(OWN)
  record(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GoalProgressDto,
  ) {
    return this.goals.record(t, id, dto, 'own');
  }
}

@TenantModuleController('performance', 'performance')
@UseGuards(NeedsPeopleGuard)
export class GoalsController {
  constructor(private readonly goals: GoalsService) {}

  @Get('goals')
  @Permissions('performance:goals:read')
  list(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
    return this.goals.all(t, q);
  }

  @Post('goals')
  @Permissions('performance:goals:write')
  add(
    @CurrentTenant() t: TenantContext,
    @Body() { employeeId, ...dto }: NewGoalForDto,
  ) {
    return this.goals.add(t, employeeId, dto, 'hr');
  }

  @Put('goals/:id')
  @Permissions('performance:goals:write')
  update(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GoalChangesDto,
  ) {
    return this.goals.update(t, id, dto, 'hr');
  }

  @Get('goals/:id/progress')
  @Permissions('performance:goals:read')
  history(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.goals.history(t, id, 'hr');
  }

  @Post('goals/:id/progress')
  @Permissions('performance:goals:write')
  record(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GoalProgressDto,
  ) {
    return this.goals.record(t, id, dto, 'hr');
  }
}
