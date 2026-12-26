import { Body, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { SharedAccess } from '../../core/common/decorators/shared-access.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { permits } from '../../core/approvals/permits';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { NewTicketDto, ReplyDto, TicketQueryDto } from './dto/tickets.dto';
import { TicketsService } from './tickets.service';

const OWN = "Only the employee linked to the caller's own login";

@TenantModuleController('helpdesk', 'helpdesk')
export class HelpdeskSelfController {
  constructor(private readonly tickets: TicketsService) {}

  /** Which helpdesk screens to offer. The routes themselves enforce this. */
  @Get('access')
  @SharedAccess('Says only what the caller may do')
  access(@CurrentTenant() t: TenantContext) {
    return {
      requests: permits(t, 'helpdesk:requests:read'),
      grievances: permits(t, 'helpdesk:grievances:read'),
      announcements: permits(t, 'helpdesk:announcements:read'),
    };
  }

  @Get('me/tickets')
  @SharedAccess(OWN)
  mine(@CurrentTenant() t: TenantContext, @Query() q: TicketQueryDto) {
    return this.tickets.mine(t, q);
  }

  @Post('me/tickets')
  @SharedAccess(OWN)
  raise(@CurrentTenant() t: TenantContext, @Body() dto: NewTicketDto) {
    return this.tickets.raise(t, dto);
  }

  @Get('me/tickets/:id')
  @SharedAccess(OWN)
  get(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.tickets.myTicket(t, id);
  }

  @Post('me/tickets/:id/replies')
  @SharedAccess(OWN)
  reply(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReplyDto,
  ) {
    return this.tickets.myReply(t, id, dto.body);
  }
}
