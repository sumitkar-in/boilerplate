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
import { ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  RequestYearCloseDto,
  ReopenYearDto,
  SetFiscalYearDto,
} from './dto/year-close.dto';
import { YearCloseService } from './year-close.service';

@TenantModuleController('accounting', 'accounting/year-close')
export class YearCloseController {
  constructor(private readonly closes: YearCloseService) {}

  @Get()
  @Permissions('accounting:periods:read')
  @ApiOkResponse({
    description:
      'The first month of the fiscal year and every close, newest first.',
  })
  list(@CurrentTenant() tenant: TenantContext) {
    return this.closes.list(tenant);
  }

  @Get('years')
  @Permissions('accounting:periods:read')
  years(@CurrentTenant() tenant: TenantContext) {
    return this.closes.years(tenant);
  }

  @Get('preview')
  @Permissions('accounting:periods:read')
  @ApiOkResponse({
    description:
      'The result a close of the year ending on yearEnd would carry to retained earnings.',
  })
  preview(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: RequestYearCloseDto,
  ) {
    return this.closes.preview(tenant, q.yearEnd);
  }

  @Put('start-month')
  @Permissions('accounting:periods:update')
  @ApiOkResponse({
    description:
      'Sets the month the fiscal year starts in. Refused while a year is closed or pending.',
  })
  setStartMonth(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: SetFiscalYearDto,
  ) {
    return this.closes.setStartMonth(tenant, dto.startMonth);
  }

  @Post()
  @Permissions('accounting:periods:update')
  @ApiOkResponse({
    description: 'Asks for a year to be closed; a second person approves it.',
  })
  request(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: RequestYearCloseDto,
  ) {
    return this.closes.request(tenant, dto.yearEnd);
  }

  @Post(':id/approve')
  @HttpCode(200)
  @Permissions('accounting:periods:approve')
  @ApiOkResponse({
    description:
      "Approves another person's close: posts the closing journals and locks the year.",
  })
  approve(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.closes.approve(tenant, id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @Permissions('accounting:periods:update')
  @ApiOkResponse({
    description: 'The requester withdraws a close that is still pending.',
  })
  cancel(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.closes.cancel(tenant, id);
  }

  @Post(':id/reopen')
  @HttpCode(200)
  @Permissions('accounting:periods:approve')
  @ApiOkResponse({
    description:
      'Reopens the latest closed year: reverses its closing journals and lifts the lock. A reason is required.',
  })
  reopen(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReopenYearDto,
  ) {
    return this.closes.reopen(tenant, id, dto.reason);
  }
}
