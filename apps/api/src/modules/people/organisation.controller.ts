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
import { PeopleScope } from './branch-scope';
import {
  CreateTeamDto,
  EndTeamMemberDto,
  HeadcountQueryDto,
  TeamMemberDto,
  UpdateTeamDto,
} from './dto/team.dto';
import { OrgViewsService } from './org-views.service';
import { TeamsService } from './teams.service';

@TenantModuleController('people', 'people')
export class OrganisationController {
  constructor(
    private readonly views: OrgViewsService,
    private readonly teams: TeamsService,
    private readonly scope: PeopleScope,
  ) {}

  @Get('org-chart')
  @Permissions('people:profiles:read')
  chart(@CurrentTenant() t: TenantContext) {
    return this.scope.employeeIds(t).then((only) => this.views.chart(t, only));
  }

  @Get('headcount')
  @Permissions('people:profiles:read')
  headcount(@CurrentTenant() t: TenantContext, @Query() q: HeadcountQueryDto) {
    return this.scope
      .employeeIds(t)
      .then((only) => this.views.headcount(t, q.months, only));
  }

  @Get('teams')
  @Permissions('people:profiles:read')
  list(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
    return this.teams.list(t, q);
  }

  @Post('teams')
  @Permissions('people:settings:update')
  create(@CurrentTenant() t: TenantContext, @Body() dto: CreateTeamDto) {
    return this.teams.create(t, dto);
  }

  @Patch('teams/:id')
  @Permissions('people:settings:update')
  update(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTeamDto,
  ) {
    return this.teams.update(t, id, dto);
  }

  @Get('teams/:id/members')
  @Permissions('people:profiles:read')
  members(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.scope
      .employeeIds(t)
      .then((only) => this.teams.members(t, id, only));
  }

  @Post('teams/:id/members')
  @Permissions('people:profiles:update')
  addMember(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TeamMemberDto,
  ) {
    return this.scope
      .assertEmployee(t, dto.employeeId)
      .then(() => this.teams.addMember(t, id, dto));
  }

  @Post('teams/:id/members/:memberId/end')
  @Permissions('people:profiles:update')
  endMember(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body() dto: EndTeamMemberDto,
  ) {
    return this.scope
      .employeeIds(t)
      .then((only) => this.teams.endMember(t, id, memberId, dto.toDate, only));
  }
}
