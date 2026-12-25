import {
  Body,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EinvoiceCancelDto, EinvoiceSubmitDto } from './dto/einvoice.dto';
import { EinvoiceService } from './einvoice.service';

@TenantModuleController('accounting', 'accounting/einvoices')
export class EinvoiceController {
  constructor(private readonly service: EinvoiceService) {}

  @Get()
  @Permissions('accounting:tax-lines:read')
  list(@CurrentTenant() tenant: TenantContext, @Query() q: ListQueryDto) {
    return this.service.list(tenant, q);
  }

  @Get(':voucherId/json')
  @Permissions('accounting:tax-lines:read')
  json(
    @CurrentTenant() tenant: TenantContext,
    @Param('voucherId', ParseUUIDPipe) voucherId: string,
  ) {
    return this.service.json(tenant, voucherId, 'einvoice');
  }

  @Post(':voucherId/submit')
  @HttpCode(202)
  @Permissions('accounting:vouchers:create')
  submit(
    @CurrentTenant() tenant: TenantContext,
    @Param('voucherId', ParseUUIDPipe) voucherId: string,
    @Body() dto: EinvoiceSubmitDto,
  ) {
    return this.service.submit(tenant, voucherId, dto);
  }

  @Post(':voucherId/cancel')
  @HttpCode(200)
  @Permissions('accounting:vouchers:create')
  cancel(
    @CurrentTenant() tenant: TenantContext,
    @Param('voucherId', ParseUUIDPipe) voucherId: string,
    @Body() dto: EinvoiceCancelDto,
  ) {
    return this.service.cancel(tenant, voucherId, dto);
  }
}
