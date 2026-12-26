import { Get, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Roles } from '../../core/common/decorators/roles.decorator';
import { RolesGuard } from '../../core/common/guards/roles.guard';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { NotificationsService } from './notifications.service';

@TenantModuleController('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  // The log holds what was sent to everyone, message bodies included.
  @Get()
  @Permissions('modules:read')
  @Roles('owner', 'admin')
  @UseGuards(RolesGuard)
  @ApiOkResponse({
    description:
      'The send log with search, filters, sorting and pagination. Owners and admins only.',
  })
  findAll(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ListQueryDto,
  ) {
    return this.notificationsService.findAll(tenant, query);
  }
}
