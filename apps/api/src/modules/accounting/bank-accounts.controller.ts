import {
  Body,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { BankOpeningDto } from './dto/bank-opening.dto';
import { CreateBankAccountDto } from './dto/create-bank-account.dto';
import { UpdateBankAccountDto } from './dto/update-bank-account.dto';
import { BankAccountsService } from './bank-accounts.service';

@TenantModuleController('accounting', 'accounting/bank-accounts')
export class BankAccountsController {
  constructor(private readonly service: BankAccountsService) {}

  @Get()
  @Permissions('accounting:bank-accounts:read')
  @ApiOkResponse({
    description:
      'Lists Bank Account records with search, filters, sorting and pagination.',
  })
  findAll(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ListQueryDto,
  ) {
    return this.service.findAll(tenant, query);
  }

  @Post()
  @Permissions('accounting:bank-accounts:create')
  @ApiCreatedResponse({ description: 'Creates a Bank Account.' })
  create(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: CreateBankAccountDto,
  ) {
    return this.service.create(tenant, dto);
  }

  @Post(':id/opening')
  @Permissions('accounting:bank-accounts:create')
  @ApiCreatedResponse({
    description: 'Posts the opening balance of the account as a dated voucher.',
  })
  opening(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: BankOpeningDto,
  ) {
    return this.service.opening(tenant, id, dto);
  }

  @Get(':id')
  @Permissions('accounting:bank-accounts:read')
  @ApiOkResponse({ description: 'Returns a Bank Account by id.' })
  findOne(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(tenant, id);
  }

  @Patch(':id')
  @Permissions('accounting:bank-accounts:update')
  @ApiOkResponse({ description: 'Updates a Bank Account.' })
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBankAccountDto,
  ) {
    return this.service.update(tenant, id, dto);
  }

  @Delete(':id')
  @Permissions('accounting:bank-accounts:delete')
  @ApiOkResponse({ description: 'Deletes a Bank Account.' })
  remove(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(tenant, id);
  }
}
