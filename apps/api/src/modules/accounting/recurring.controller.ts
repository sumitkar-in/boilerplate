import {
  Patch,
  Body,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { RecurringDto, UpdateRecurringDto } from './dto/recurring.dto';
import { RecurringService } from './recurring.service';

@TenantModuleController('accounting', 'accounting/recurring')
export class RecurringController {
  constructor(private readonly recurring: RecurringService) {}

  @Get()
  @Permissions('accounting:voucher-drafts:read')
  @ApiOkResponse({ description: 'Lists recurring entries.' })
  findAll(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ListQueryDto,
  ) {
    return this.recurring.findAll(tenant, query);
  }

  // It may post without anyone looking, so it needs the right to post.
  @Post()
  @Permissions('accounting:voucher-drafts:create', 'accounting:vouchers:create')
  @ApiCreatedResponse({ description: 'Repeats a draft on a schedule.' })
  create(@CurrentTenant() tenant: TenantContext, @Body() dto: RecurringDto) {
    return this.recurring.create(tenant, dto);
  }

  @Patch(':id')
  @Permissions('accounting:voucher-drafts:create')
  @ApiOkResponse({ description: 'Changes the schedule from the next date on.' })
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRecurringDto,
  ) {
    return this.recurring.update(tenant, id, dto);
  }

  @Get(':id/runs')
  @Permissions('accounting:voucher-drafts:read')
  @ApiOkResponse({ description: 'The latest runs.' })
  runs(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.recurring.runs(tenant, id);
  }

  @Post(':id/pause')
  @HttpCode(200)
  @Permissions('accounting:voucher-drafts:update')
  @ApiOkResponse({ description: 'Stops making entries.' })
  pause(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.recurring.setPaused(tenant, id, true);
  }

  @Post(':id/resume')
  @HttpCode(200)
  @Permissions('accounting:voucher-drafts:update', 'accounting:vouchers:create')
  @ApiOkResponse({ description: 'Starts again, catching up missed dates.' })
  resume(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.recurring.setPaused(tenant, id, false);
  }
}
