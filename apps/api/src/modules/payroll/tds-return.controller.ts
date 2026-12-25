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
import { PayrollCompaniesService } from './companies.service';
import { CompanyQueryDto, CompanyTanDto } from './dto/company.dto';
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
    private readonly companies: PayrollCompaniesService,
  ) {}

  @Get('companies')
  @Permissions('payroll:returns:read')
  list(@CurrentTenant() t: TenantContext) {
    return this.companies.list(t);
  }

  @Put('companies/:id/tan')
  @Permissions('payroll:settings:update')
  setTan(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompanyTanDto,
  ) {
    return this.companies.setTan(t, id, dto.tan);
  }

  @Get('challans')
  @Permissions('payroll:returns:read')
  challans(@CurrentTenant() t: TenantContext, @Query() q: CompanyQueryDto) {
    return this.returns.challans(t, q.company);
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
    return this.files.tdsReturn(t, dto.year, dto.quarter, dto.company);
  }
}
