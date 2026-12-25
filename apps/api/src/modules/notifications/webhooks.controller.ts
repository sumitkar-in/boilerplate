import {
  Body,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { Roles } from '../../core/common/decorators/roles.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { RolesGuard } from '../../core/common/guards/roles.guard';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { CreateWebhookDto, UpdateWebhookDto } from './dto/webhook.dto';
import { WebhooksService } from './webhooks.service';

/** Owners and admins only: the role check also keeps API keys out. */
@TenantModuleController('notifications', 'notifications/webhooks')
@Roles('owner', 'admin')
@UseGuards(RolesGuard)
export class WebhooksController {
  constructor(private readonly webhooks: WebhooksService) {}

  @Get()
  @Permissions('tenant:settings:read')
  list(@CurrentTenant() t: TenantContext) {
    return this.webhooks.list(t);
  }

  @Post()
  @Permissions('tenant:settings:update')
  create(@CurrentTenant() t: TenantContext, @Body() dto: CreateWebhookDto) {
    return this.webhooks.create(t, dto);
  }

  @Patch(':id')
  @Permissions('tenant:settings:update')
  update(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWebhookDto,
  ) {
    return this.webhooks.setEnabled(t, id, dto.enabled);
  }

  @Delete(':id')
  @Permissions('tenant:settings:update')
  remove(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.webhooks.remove(t, id);
  }

  @Get(':id/deliveries')
  @Permissions('tenant:settings:read')
  deliveries(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.webhooks.deliveries(t, id);
  }

  @Post('deliveries/:id/resend')
  @Permissions('tenant:settings:update')
  resend(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.webhooks.resend(t, id);
  }
}
