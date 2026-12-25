import { Body, Get, Post, Put } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { CashFlowService } from './cash-flow.service';
import { CashFlowClassDto } from './dto/cash-flow.dto';
import { ChartService } from './chart.service';

@TenantModuleController('accounting', 'accounting/chart')
export class ChartController {
  constructor(
    private readonly chart: ChartService,
    private readonly cashFlow: CashFlowService,
  ) {}

  @Get('tree')
  @Permissions('accounting:groups:read')
  @ApiOkResponse({
    description:
      'Chart of accounts as a tree of groups, child groups and ledgers.',
  })
  tree(@CurrentTenant() tenant: TenantContext) {
    return this.chart.tree(tenant);
  }

  @Get('balances')
  @Permissions('accounting:reports:read')
  @ApiOkResponse({
    description:
      'Each posted ledger: balance at the start of this financial year and today (debit positive).',
  })
  balances(@CurrentTenant() tenant: TenantContext) {
    return this.chart.balances(tenant);
  }

  @Get('cash-flow-classes')
  @Permissions('accounting:groups:read')
  @ApiOkResponse({
    description: 'Balance sheet groups with their cash flow class.',
  })
  cashFlowClasses(@CurrentTenant() tenant: TenantContext) {
    return this.cashFlow.classes(tenant);
  }

  @Put('cash-flow-classes')
  @Permissions('accounting:groups:update')
  @ApiOkResponse({ description: "Sets one group's cash flow class." })
  setCashFlowClass(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: CashFlowClassDto,
  ) {
    return this.cashFlow.setClass(tenant, dto.groupId, dto.cashFlowClass);
  }

  @Post('seed-default')
  @Permissions('accounting:groups:create')
  @ApiCreatedResponse({
    description:
      'Installs the default group-tree chart and system ledgers (repeatable).',
  })
  seedDefault(@CurrentTenant() tenant: TenantContext) {
    return this.chart.seedDefault(tenant);
  }
}
