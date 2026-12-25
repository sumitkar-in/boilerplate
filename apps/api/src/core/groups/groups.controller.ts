import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentTenant } from '../common/decorators/current-tenant.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import type { TenantContext } from '../tenants/tenant-context';
import { UserGroupDto, UserGroupMembersDto } from './group.dto';
import { GroupsService } from './groups.service';

@ApiTags('groups')
@ApiBearerAuth()
@ApiSecurity('tenant')
@UseGuards(PermissionsGuard)
@Controller('groups')
export class GroupsController {
  constructor(private readonly groups: GroupsService) {}

  @Get()
  @Permissions('tenant:members:read')
  list(@CurrentTenant() t: TenantContext) {
    return this.groups.list(t);
  }

  @Get('people')
  @Permissions('tenant:members:read')
  people(@CurrentTenant() t: TenantContext) {
    return this.groups.people(t);
  }

  @Post()
  @Permissions('tenant:members:update')
  create(@CurrentTenant() t: TenantContext, @Body() dto: UserGroupDto) {
    return this.groups.create(t, dto);
  }

  @Patch(':id')
  @Permissions('tenant:members:update')
  rename(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UserGroupDto,
  ) {
    return this.groups.rename(t, id, dto);
  }

  @Put(':id/members')
  @Permissions('tenant:members:update')
  setMembers(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UserGroupMembersDto,
  ) {
    return this.groups.setMembers(t, id, dto);
  }

  @Delete(':id')
  @Permissions('tenant:members:update')
  remove(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.groups.remove(t, id);
  }
}
