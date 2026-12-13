import {
  Body,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AccountsService } from './accounts.service';
import {
  AccrueDto,
  CreateAccountDto,
  CreateProductDto,
  IdempotentDto,
  PrepayDto,
  RateRevisionDto,
  RepayDto,
  UpdateLoansSettingsDto,
  UpdateProductDto,
} from './dto/loans.dto';
import { LifecycleService } from './lifecycle.service';
import { LoansSettingsService } from './loans-settings.service';
import { ProductsService } from './products.service';

@TenantModuleController('loans', 'loans')
export class LoansController {
  constructor(
    private readonly products: ProductsService,
    private readonly accounts: AccountsService,
    private readonly lifecycle: LifecycleService,
    private readonly settings: LoansSettingsService,
  ) {}

  @Get('settings')
  @Permissions('loans:settings:read')
  getSettings(@CurrentTenant() t: TenantContext) {
    return this.settings.get(t);
  }

  @Put('settings')
  @Permissions('loans:settings:update')
  putSettings(
    @CurrentTenant() t: TenantContext,
    @Body() dto: UpdateLoansSettingsDto,
  ) {
    return this.settings.update(t, dto);
  }

  @Get('products')
  @Permissions('loans:products:read')
  listProducts(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
    return this.products.findAll(t, q);
  }

  @Post('products')
  @Permissions('loans:products:create')
  createProduct(
    @CurrentTenant() t: TenantContext,
    @Body() dto: CreateProductDto,
  ) {
    return this.products.createFromDto(t, dto);
  }

  @Patch('products/:id')
  @Permissions('loans:products:update')
  updateProduct(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductDto,
  ) {
    return this.products.updateFromDto(t, id, dto);
  }

  @Delete('products/:id')
  @Permissions('loans:products:delete')
  removeProduct(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.products.remove(t, id);
  }

  @Get('accounts')
  @Permissions('loans:accounts:read')
  listAccounts(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
    return this.accounts.findAll(t, q);
  }

  @Post('accounts')
  @Permissions('loans:accounts:create')
  createAccount(
    @CurrentTenant() t: TenantContext,
    @Body() dto: CreateAccountDto,
  ) {
    return this.accounts.create(t, dto);
  }

  @Get('accounts/:id')
  @Permissions('loans:accounts:read')
  account(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.accounts.findOne(t, id);
  }

  @Get('accounts/:id/schedule')
  @Permissions('loans:accounts:read')
  schedule(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.accounts.schedule(t, id);
  }

  @Get('accounts/:id/events')
  @Permissions('loans:events:read')
  events(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.accounts.events(t, id);
  }

  @Post('accounts/:id/rate-revisions')
  @Permissions('loans:accounts:update')
  revise(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RateRevisionDto,
  ) {
    return this.accounts.reviseRate(t, id, dto);
  }

  @Post('accounts/:id/disburse')
  @Permissions('loans:accounts:post')
  disburse(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: IdempotentDto,
  ) {
    return this.lifecycle.disburse(t, id, dto);
  }

  @Post('accounts/:id/repay')
  @Permissions('loans:accounts:post')
  repay(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RepayDto,
  ) {
    return this.lifecycle.repay(t, id, dto);
  }

  @Post('accounts/:id/prepay')
  @Permissions('loans:accounts:post')
  prepay(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PrepayDto,
  ) {
    return this.lifecycle.prepay(t, id, dto);
  }

  @Post('accrue')
  @Permissions('loans:accounts:post')
  accrue(@CurrentTenant() t: TenantContext, @Body() dto: AccrueDto) {
    return this.lifecycle.accrue(t, dto);
  }
}
