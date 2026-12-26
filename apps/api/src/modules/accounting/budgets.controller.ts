import {
  Body,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { BudgetsService } from './budgets.service';
import { CostTemplatesService } from './cost-templates.service';
import { BudgetDto, CostTemplateDto, SplitDto } from './dto/budget.dto';

@TenantModuleController('accounting', 'accounting/budgets')
export class BudgetsController {
  constructor(private readonly budgets: BudgetsService) {}

  @Get()
  @Permissions('accounting:reports:read')
  @ApiOkResponse({ description: 'Lists budgets and their versions.' })
  findAll(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ListQueryDto,
  ) {
    return this.budgets.findAll(tenant, query);
  }

  @Post()
  @Permissions('accounting:ledgers:create')
  @ApiCreatedResponse({ description: 'A draft budget.' })
  create(@CurrentTenant() tenant: TenantContext, @Body() dto: BudgetDto) {
    return this.budgets.create(tenant, dto);
  }

  @Get(':id')
  @Permissions('accounting:reports:read')
  @ApiOkResponse({ description: 'One budget with its lines.' })
  findOne(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.budgets.findOne(tenant, id);
  }

  @Get(':id/variance')
  @Permissions('accounting:reports:read')
  @ApiOkResponse({ description: 'Budget against actual, line by line.' })
  variance(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.budgets.variance(tenant, id);
  }

  @Put(':id')
  @Permissions('accounting:ledgers:update')
  @ApiOkResponse({ description: 'Replaces a draft. Author only.' })
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: BudgetDto,
  ) {
    return this.budgets.update(tenant, id, dto);
  }

  @Post(':id/submit')
  @HttpCode(200)
  @Permissions('accounting:ledgers:update')
  @ApiOkResponse({ description: 'Sends a draft for approval.' })
  submit(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.budgets.submit(tenant, id);
  }

  @Post(':id/approve')
  @HttpCode(200)
  @Permissions('accounting:vouchers:approve')
  @ApiOkResponse({ description: 'Approves; never the author.' })
  approve(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.budgets.approve(tenant, id);
  }

  @Post(':id/reject')
  @HttpCode(200)
  @Permissions('accounting:vouchers:approve')
  @ApiOkResponse({ description: 'Returns it to its author.' })
  reject(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.budgets.reject(tenant, id);
  }

  @Post(':id/revise')
  @HttpCode(200)
  @Permissions('accounting:ledgers:update')
  @ApiOkResponse({
    description: 'Starts the next version of an approved budget.',
  })
  revise(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.budgets.revise(tenant, id);
  }
}

@TenantModuleController('accounting', 'accounting/cost-templates')
export class CostTemplatesController {
  constructor(private readonly templates: CostTemplatesService) {}

  @Get()
  @Permissions('accounting:reports:read')
  @ApiOkResponse({ description: 'Lists split templates.' })
  list(@CurrentTenant() tenant: TenantContext) {
    return this.templates.list(tenant);
  }

  @Post()
  @Permissions('accounting:ledgers:create')
  @ApiCreatedResponse({ description: 'A split whose shares add to 100%.' })
  create(@CurrentTenant() tenant: TenantContext, @Body() dto: CostTemplateDto) {
    return this.templates.create(tenant, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  @Permissions('accounting:ledgers:update')
  remove(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.templates.remove(tenant, id);
  }

  @Post(':id/split')
  @HttpCode(200)
  @Permissions('accounting:reports:read')
  @ApiOkResponse({ description: 'An amount split exactly by the template.' })
  split(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SplitDto,
  ) {
    return this.templates.split(tenant, id, dto.amountMinor);
  }
}
