import {
  Body,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { SharedAccess } from '../../core/common/decorators/shared-access.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  ApproveExitDto,
  ClearanceDto,
  InterviewDto,
  RecordExitDto,
  ResignDto,
} from './dto/exit.dto';
import { ExitsService } from './exits.service';
import { UserLinksService } from './user-links.service';

const OWN = 'Only the signed-in person, found by their linked employee record';

@TenantModuleController('people', 'people')
export class ExitsController {
  constructor(
    private readonly exits: ExitsService,
    private readonly links: UserLinksService,
  ) {}

  @Get('me/resignation')
  @SharedAccess(OWN)
  async mine(@CurrentTenant() t: TenantContext) {
    return this.exits.mine(t, (await this.links.self(t)).id);
  }

  @Post('me/resignation')
  @SharedAccess(OWN)
  async resign(@CurrentTenant() t: TenantContext, @Body() dto: ResignDto) {
    const employeeId = (await this.links.self(t)).id;
    return this.exits.record(t, { ...dto, employeeId, kind: 'resignation' });
  }

  @Post('me/resignation/withdraw')
  @HttpCode(200)
  @SharedAccess(OWN)
  async withdraw(@CurrentTenant() t: TenantContext) {
    return this.exits.withdraw(t, (await this.links.self(t)).id);
  }

  @Get('exits')
  @Permissions('people:profiles:read')
  list(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
    return this.exits.list(t, q);
  }

  @Get('exit-report')
  @Permissions('people:profiles:read')
  report(@CurrentTenant() t: TenantContext) {
    return this.exits.summary(t);
  }

  @Post('exits')
  @Permissions('people:profiles:update')
  async record(@CurrentTenant() t: TenantContext, @Body() dto: RecordExitDto) {
    return this.exits.record(t, dto);
  }

  @Get('exits/:id')
  @Permissions('people:profiles:read')
  detail(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.exits.detail(t, id);
  }

  @Post('exits/:id/approve')
  @HttpCode(200)
  @Permissions('people:profiles:update')
  approve(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApproveExitDto,
  ) {
    return this.exits.approve(t, id, dto.lastWorkingDay);
  }

  @Post('exits/:id/reject')
  @HttpCode(200)
  @Permissions('people:profiles:update')
  reject(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.exits.reject(t, id);
  }

  @Post('exits/:id/clearances/:clearanceId')
  @HttpCode(200)
  @Permissions('people:profiles:update')
  clear(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('clearanceId', ParseUUIDPipe) clearanceId: string,
    @Body() dto: ClearanceDto,
  ) {
    return this.exits.clear(t, id, clearanceId, dto.note);
  }

  @Put('exits/:id/interview')
  @Permissions('people:profiles:update')
  interview(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InterviewDto,
  ) {
    return this.exits.interview(t, id, dto.notes);
  }
}
