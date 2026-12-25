import { EmployeeScopeInterceptor } from './branch-scope';
import {
  Body,
  Get,
  Param,
  ParseUUIDPipe,
  Put,
  UseInterceptors,
} from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { SharedAccess } from '../../core/common/decorators/shared-access.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { UserLinkDto } from './dto/user-link.dto';
import { UserLinksService } from './user-links.service';

@UseInterceptors(EmployeeScopeInterceptor)
@TenantModuleController('people', 'people')
export class SelfController {
  constructor(private readonly links: UserLinksService) {}

  @Get('me')
  @SharedAccess("Returns only the employee linked to the caller's own login")
  me(@CurrentTenant() t: TenantContext) {
    return this.links.self(t);
  }

  @Get('profiles/:employeeId/user-link')
  @Permissions('tenant:members:read')
  async link(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
  ) {
    return { userId: await this.links.userIdFor(t, id) };
  }

  @Put('profiles/:employeeId/user-link')
  @Permissions('tenant:members:update')
  setLink(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
    @Body() dto: UserLinkDto,
  ) {
    return this.links.set(t, id, dto.userId);
  }
}
