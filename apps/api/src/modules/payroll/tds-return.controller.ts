import { Body, Delete, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { ChallanDto, TdsReturnDto } from './dto/tds-return.dto';
import { PayrollCsvService } from './payroll-csv.service';
import { TdsReturnService } from './tds-return.service';

/** Tax deposits and the quarterly salary tax figures. */
@TenantModuleController('payroll')
export class TdsReturnController {
  constructor(
    private readonly returns: TdsReturnService,
    private readonly files: PayrollCsvService,
  ) {}

  @Get('challans')
  @Permissions('payroll:returns:read')
  challans(@CurrentTenant() t: TenantContext) {
    return this.returns.challans(t);
  }

  @Post('challans')
  @Permissions('payroll:returns:create')
  add(@CurrentTenant() t: TenantContext, @Body() dto: ChallanDto) {
    return this.returns.addChallan(t, dto);
  }

  @Delete('challans/:id')
  @Permissions('payroll:returns:delete')
  remove(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.returns.removeChallan(t, id);
  }

  @Post('tds-return')
  @Permissions('payroll:runs:export')
  file(@CurrentTenant() t: TenantContext, @Body() dto: TdsReturnDto) {
    return this.files.tdsReturn(t, dto.year, dto.quarter);
  }
}
