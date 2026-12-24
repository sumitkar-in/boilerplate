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
import { CreateSalesReturnDto, ReturnPreviewDto } from './dto/returns.dto';
import { SalesReturnsService } from './sales-returns.service';
import { ReturnsService } from './returns.service';

/** Items of a bill coming back; each return is its own posted document. */
@TenantModuleController('retail', 'retail/sales-returns')
export class SalesReturnsController {
  constructor(
    private readonly sales: SalesReturnsService,
    private readonly returns: ReturnsService,
  ) {}

  @Get()
  @Permissions('retail:bills:read')
  list(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
    return this.returns.list(t, 'sale', q);
  }

  @Get('source/:billId')
  @Permissions('retail:bills:read')
  source(
    @CurrentTenant() t: TenantContext,
    @Param('billId', ParseUUIDPipe) id: string,
  ) {
    return this.sales.source(t, id);
  }

  @Post('source/:billId/preview')
  @HttpCode(200)
  @Permissions('retail:bills:read')
  preview(
    @CurrentTenant() t: TenantContext,
    @Param('billId', ParseUUIDPipe) id: string,
    @Body() dto: ReturnPreviewDto,
  ) {
    return this.sales.preview(t, id, dto.lines);
  }

  @Post('source/:billId')
  @Permissions('retail:bills:return')
  create(
    @CurrentTenant() t: TenantContext,
    @Param('billId', ParseUUIDPipe) id: string,
    @Body() dto: CreateSalesReturnDto,
  ) {
    return this.sales.create(t, id, dto);
  }

  @Get(':id')
  @Permissions('retail:bills:read')
  get(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.returns.get(t, 'sale', id);
  }
}
