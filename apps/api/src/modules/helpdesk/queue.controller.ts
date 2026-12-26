import {
  Body,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import type { HelpdeskKind } from '@boilerplate/contracts';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  StaffReplyDto,
  TicketQueryDto,
  TicketUpdateDto,
} from './dto/tickets.dto';
import { SlaDto } from './dto/sla.dto';
import { SlaService } from './sla.service';
import { TicketsService } from './tickets.service';

const REQUESTS: HelpdeskKind[] = ['request', 'feedback'];
const GRIEVANCES: HelpdeskKind[] = ['grievance'];

@TenantModuleController('helpdesk', 'helpdesk')
export class SlaController {
  constructor(private readonly sla: SlaService) {}

  @Get('sla')
  @Permissions('helpdesk:requests:read')
  targets(@CurrentTenant() t: TenantContext) {
    return this.sla.targets(t);
  }

  @Put('sla')
  @Permissions('helpdesk:requests:update')
  save(@CurrentTenant() t: TenantContext, @Body() dto: SlaDto) {
    return this.sla.save(t, dto);
  }

  @Get('report')
  @Permissions('helpdesk:requests:read')
  report(@CurrentTenant() t: TenantContext) {
    return this.sla.report(t);
  }
}

@TenantModuleController('helpdesk', 'helpdesk/tickets')
export class RequestQueueController {
  constructor(private readonly tickets: TicketsService) {}

  @Get()
  @Permissions('helpdesk:requests:read')
  list(@CurrentTenant() t: TenantContext, @Query() q: TicketQueryDto) {
    return this.tickets.queue(t, REQUESTS, q);
  }

  @Get(':id')
  @Permissions('helpdesk:requests:read')
  get(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.tickets.ticket(t, REQUESTS, id);
  }

  @Post(':id/replies')
  @Permissions('helpdesk:requests:update')
  reply(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: StaffReplyDto,
  ) {
    return this.tickets.reply(t, REQUESTS, id, dto);
  }

  @Patch(':id')
  @Permissions('helpdesk:requests:update')
  update(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TicketUpdateDto,
  ) {
    return this.tickets.update(t, REQUESTS, id, dto);
  }
}

@TenantModuleController('helpdesk', 'helpdesk/grievances')
export class GrievanceController {
  constructor(private readonly tickets: TicketsService) {}

  @Get()
  @Permissions('helpdesk:grievances:read')
  list(@CurrentTenant() t: TenantContext, @Query() q: TicketQueryDto) {
    return this.tickets.queue(t, GRIEVANCES, q);
  }

  @Get(':id')
  @Permissions('helpdesk:grievances:read')
  get(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.tickets.ticket(t, GRIEVANCES, id);
  }

  @Post(':id/replies')
  @Permissions('helpdesk:grievances:update')
  reply(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: StaffReplyDto,
  ) {
    return this.tickets.reply(t, GRIEVANCES, id, dto);
  }

  @Patch(':id')
  @Permissions('helpdesk:grievances:update')
  update(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TicketUpdateDto,
  ) {
    return this.tickets.update(t, GRIEVANCES, id, dto);
  }
}
