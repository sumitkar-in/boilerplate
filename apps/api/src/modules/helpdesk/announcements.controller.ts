import {
  Body,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { SharedAccess } from '../../core/common/decorators/shared-access.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AnnouncementsService } from './announcements.service';
import { AnnouncementDto } from './dto/announcement.dto';

@TenantModuleController('helpdesk', 'helpdesk')
export class AnnouncementsController {
  constructor(private readonly announcements: AnnouncementsService) {}

  @Get('me/announcements')
  @SharedAccess("Shows what is published for the caller's own branch")
  mine(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
    return this.announcements.mine(t, q);
  }

  @Get('announcements')
  @Permissions('helpdesk:announcements:read')
  all(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
    return this.announcements.all(t, q);
  }

  @Post('announcements')
  @Permissions('helpdesk:announcements:create')
  add(@CurrentTenant() t: TenantContext, @Body() dto: AnnouncementDto) {
    return this.announcements.add(t, dto);
  }

  @Put('announcements/:id')
  @Permissions('helpdesk:announcements:update')
  update(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AnnouncementDto,
  ) {
    return this.announcements.update(t, id, dto);
  }

  @Delete('announcements/:id')
  @Permissions('helpdesk:announcements:delete')
  remove(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.announcements.remove(t, id);
  }
}
