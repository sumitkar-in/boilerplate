import {
  Body,
  Get,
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
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EntryQueryDto } from './dto/entry-query.dto';
import { ExpenseDto, IncomeDto } from './dto/invoice.dto';
import { EntriesService } from './entries.service';

/** Expense and income entries. Posting, approval, cancel and attachments are those of voucher drafts. */
@TenantModuleController('accounting', 'accounting')
export class EntriesController {
  constructor(private readonly entries: EntriesService) {}

  @Get('expense-entries/report')
  @Permissions('accounting:voucher-drafts:read')
  @ApiOkResponse({ description: 'Posted expense totals by account.' })
  reportExpense(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: EntryQueryDto,
  ) {
    return this.entries.report(tenant, 'expense', query);
  }

  @Get('expense-entries')
  @Permissions('accounting:voucher-drafts:read')
  @ApiOkResponse({ description: 'Lists expense entries.' })
  listExpense(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: EntryQueryDto,
  ) {
    return this.entries.list(tenant, 'expense', query);
  }

  @Post('expense-entries')
  @Permissions('accounting:voucher-drafts:create')
  @ApiCreatedResponse({
    description: 'Saves a expense entry. No balance changes.',
  })
  createExpense(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: ExpenseDto,
  ) {
    return this.entries.create(tenant, 'expense', dto);
  }

  @Put('expense-entries/:id')
  @Permissions('accounting:voucher-drafts:update')
  @ApiOkResponse({ description: 'Replaces an entry. Creator only.' })
  reviseExpense(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ExpenseDto,
  ) {
    return this.entries.revise(tenant, 'expense', id, dto);
  }

  @Get('income-entries/report')
  @Permissions('accounting:voucher-drafts:read')
  @ApiOkResponse({ description: 'Posted income totals by account.' })
  reportIncome(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: EntryQueryDto,
  ) {
    return this.entries.report(tenant, 'income', query);
  }

  @Get('income-entries')
  @Permissions('accounting:voucher-drafts:read')
  @ApiOkResponse({ description: 'Lists income entries.' })
  listIncome(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: EntryQueryDto,
  ) {
    return this.entries.list(tenant, 'income', query);
  }

  @Post('income-entries')
  @Permissions('accounting:voucher-drafts:create')
  @ApiCreatedResponse({
    description: 'Saves a income entry. No balance changes.',
  })
  createIncome(@CurrentTenant() tenant: TenantContext, @Body() dto: IncomeDto) {
    return this.entries.create(tenant, 'income', dto);
  }

  @Put('income-entries/:id')
  @Permissions('accounting:voucher-drafts:update')
  @ApiOkResponse({ description: 'Replaces an entry. Creator only.' })
  reviseIncome(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: IncomeDto,
  ) {
    return this.entries.revise(tenant, 'income', id, dto);
  }
}
