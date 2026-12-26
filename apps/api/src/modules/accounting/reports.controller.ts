import { RatiosService } from './ratios.service';
import { DashboardService } from './dashboard.service';
import { DashboardQueryDto } from './dto/dashboard.dto';
import { DailyBookQueryDto } from './dto/daily-book.dto';
import { StatementLayoutsService } from './statement-layouts.service';
import { StatementColumnsService } from './statement-columns.service';
import { ConflictException, Get, Headers, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { PdfService, sendPdf, safeFileName } from '../../core/pdf';
import { ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  AgeingQueryDto,
  BookQueryDto,
  BalanceSheetQueryDto,
  ByBranchQueryDto,
  ByCostCentreQueryDto,
  ProfitLossQueryDto,
  BalanceSheetScheduleQueryDto,
  CashFlowStatementQueryDto,
  SectionedProfitLossQueryDto,
  DayBookQueryDto,
  LedgerReportQueryDto,
  TrialBalanceQueryDto,
  TrialBalanceOptionsDto,
} from './dto/report-query.dto';
import { BooksService } from './books.service';
import { AgeingService } from './ageing.service';
import { CostCentreReportsService } from './cost-centre-reports.service';
import { CashFlowService } from './cash-flow.service';
import { BranchReportsService } from './branch-reports.service';
import { ReportsService } from './reports.service';
import {
  balanceSheetPdf,
  profitLossPdf,
  trialBalancePdf,
  type BalanceSheetReport,
  type ProfitLossReport,
  type TrialBalanceReport,
} from './prints/statements.print';

/** Statements are in the base currency; without one there is nothing to print. */
function priced<T extends { currency: string | null }>(
  r: T,
): T & { currency: string } {
  if (!r.currency)
    throw new ConflictException(
      'Set the base currency in the accounting settings first',
    );
  return r as T & { currency: string };
}

/** Read-only reports; every figure is computed from posted voucher lines. */
@TenantModuleController('accounting', 'accounting/reports')
export class ReportsController {
  constructor(
    private readonly ratios: RatiosService,
    private readonly books: BooksService,
    private readonly dashboards: DashboardService,
    private readonly reports: ReportsService,
    private readonly layouts: StatementLayoutsService,
    private readonly columns: StatementColumnsService,
    private readonly ageing: AgeingService,
    private readonly byBranch: BranchReportsService,
    private readonly byCostCentre: CostCentreReportsService,
    private readonly cashFlow: CashFlowService,
    private readonly pdf: PdfService,
  ) {}

  @Get('day-book')
  @Permissions('accounting:reports:read')
  @ApiOkResponse({
    description: 'Vouchers in date order, paged, with the range total.',
  })
  dayBook(@CurrentTenant() tenant: TenantContext, @Query() q: DayBookQueryDto) {
    return this.reports.dayBook(tenant, q);
  }

  @Get('ratios')
  @Permissions('accounting:reports:read')
  @ApiOkResponse({ description: 'Liquidity, margin and gearing ratios.' })
  financialRatios(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: ProfitLossQueryDto,
  ) {
    return this.ratios.ratios(tenant, q);
  }

  @Get('dashboard')
  @Permissions('accounting:reports:read')
  @ApiOkResponse({ description: 'Headline figures for a period.' })
  dashboard(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: DashboardQueryDto,
  ) {
    return this.dashboards.figures(tenant, q);
  }

  @Get('books')
  @Permissions('accounting:reports:read')
  @ApiOkResponse({ description: 'The ledgers of the cash book or bank book.' })
  bookLedgers(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: BookQueryDto,
  ) {
    return this.books.ledgers(tenant, q.kind);
  }

  @Get('books/daily')
  @Permissions('accounting:reports:read')
  @ApiOkResponse({ description: 'Opening and closing of each day of a book.' })
  daily(@CurrentTenant() tenant: TenantContext, @Query() q: DailyBookQueryDto) {
    return this.books.daily(tenant, q);
  }

  @Get('ledger')
  @Permissions('accounting:reports:read')
  @ApiOkResponse({
    description:
      'One ledger with opening balance, running balance per line and closing balance.',
  })
  ledger(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: LedgerReportQueryDto,
  ) {
    return this.reports.ledger(tenant, q);
  }

  @Get('by-branch/profit-loss')
  @Permissions('accounting:reports:read')
  @ApiOkResponse({
    description:
      'Profit and loss with a column per branch, one for vouchers without a branch, and the consolidated total.',
  })
  profitLossByBranch(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: ByBranchQueryDto,
  ) {
    return this.byBranch.profitLoss(tenant, q);
  }

  @Get('by-branch/balance-sheet')
  @Permissions('accounting:reports:read')
  @ApiOkResponse({ description: 'The balance sheet with one column a branch.' })
  balanceSheetByBranch(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: ByBranchQueryDto,
  ) {
    return this.byBranch.balanceSheet(tenant, q);
  }

  @Get('by-branch/trial-balance')
  @Permissions('accounting:reports:read')
  @ApiOkResponse({
    description:
      'Closing balance of every ledger per branch; every column balances on its own.',
  })
  trialBalanceByBranch(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: ByBranchQueryDto,
  ) {
    return this.byBranch.trialBalance(tenant, q);
  }

  @Get('by-cost-centre/profit-loss')
  @Permissions('accounting:reports:read')
  @ApiOkResponse({
    description:
      'Profit and loss with a column per cost centre, one for amounts without one, and the total.',
  })
  profitLossByCostCentre(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: ByCostCentreQueryDto,
  ) {
    return this.byCostCentre.profitLoss(tenant, q);
  }

  @Get('profit-loss')
  @Permissions('accounting:reports:read')
  @ApiOkResponse({
    description:
      'Income and expense over a period as a group tree with subtotals; profit is income minus expense.',
  })
  profitLoss(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: ProfitLossQueryDto,
  ) {
    return this.reports.profitLoss(tenant, q);
  }

  @Get('profit-loss/sections')
  @Permissions('accounting:reports:read')
  @ApiOkResponse({
    description:
      'Revenue to net profit by section, optionally a column a month, quarter or year.',
  })
  profitLossSections(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: SectionedProfitLossQueryDto,
  ) {
    return this.columns.profitLoss(tenant, q);
  }

  @Get('balance-sheet/schedule')
  @Permissions('accounting:reports:read')
  @ApiOkResponse({
    description:
      'The balance sheet by schedule line, optionally beside the year before.',
  })
  balanceSheetSchedule(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: BalanceSheetScheduleQueryDto,
  ) {
    return this.layouts.balanceSheet(tenant, q);
  }

  @Get('cash-flow/statement')
  @Permissions('accounting:reports:read')
  @ApiOkResponse({
    description:
      'Cash flow by the indirect or direct method, a column a period.',
  })
  cashFlowStatement(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: CashFlowStatementQueryDto,
  ) {
    return this.layouts.cashFlowStatement(tenant, q);
  }

  @Get('balance-sheet')
  @Permissions('accounting:reports:read')
  @ApiOkResponse({
    description:
      'Assets, liabilities and equity as of a date; profit to date is shown in equity. Includes a balanced flag.',
  })
  balanceSheet(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: BalanceSheetQueryDto,
  ) {
    return this.reports.balanceSheet(tenant, q);
  }

  @Get('cash-flow')
  @Permissions('accounting:reports:read')
  @ApiOkResponse({
    description:
      'Cash flow over a period by the indirect method: operating, investing and financing.',
  })
  cashFlowReport(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: TrialBalanceQueryDto,
  ) {
    return this.cashFlow.report(tenant, q);
  }

  @Get('trial-balance')
  @Permissions('accounting:reports:read')
  @ApiOkResponse({
    description:
      'Opening, period and closing balances per ledger with column totals.',
  })
  trialBalance(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: TrialBalanceOptionsDto,
  ) {
    return this.reports.trialBalance(tenant, q);
  }

  @Get('ageing')
  @Permissions('accounting:reports:read')
  @ApiOkResponse({
    description:
      'Receivables or payables ageing per party as of a date, in buckets of days past due (default 30, 60, 90).',
  })
  ageingReport(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: AgeingQueryDto,
  ) {
    return this.ageing.ageing(tenant, q);
  }

  @Get('profit-loss/pdf')
  @Permissions('accounting:reports:read')
  async profitLossPdf(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: ProfitLossQueryDto,
    @Headers('accept-language') lang: string | undefined,
    @Res() res: Response,
  ) {
    const doc = profitLossPdf(
      priced(
        (await this.reports.profitLoss(
          tenant,
          q,
        )) as unknown as ProfitLossReport,
      ),
      this.pdf.localeFor(lang),
    );
    sendPdf(
      res,
      await this.pdf.render(tenant, { ...doc, branchId: q.branchId }),
      safeFileName(doc.fileName, 'report'),
    );
  }

  @Get('balance-sheet/pdf')
  @Permissions('accounting:reports:read')
  async balanceSheetPdf(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: BalanceSheetQueryDto,
    @Headers('accept-language') lang: string | undefined,
    @Res() res: Response,
  ) {
    const doc = balanceSheetPdf(
      priced(
        (await this.reports.balanceSheet(
          tenant,
          q,
        )) as unknown as BalanceSheetReport,
      ),
      this.pdf.localeFor(lang),
    );
    sendPdf(
      res,
      await this.pdf.render(tenant, { ...doc, branchId: q.branchId }),
      safeFileName(doc.fileName, 'report'),
    );
  }

  @Get('trial-balance/pdf')
  @Permissions('accounting:reports:read')
  async trialBalancePdf(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: TrialBalanceOptionsDto,
    @Headers('accept-language') lang: string | undefined,
    @Res() res: Response,
  ) {
    const doc = trialBalancePdf(
      priced(
        (await this.reports.trialBalance(
          tenant,
          q,
        )) as unknown as TrialBalanceReport,
      ),
      this.pdf.localeFor(lang),
    );
    sendPdf(
      res,
      await this.pdf.render(tenant, { ...doc, branchId: q.branchId }),
      safeFileName(doc.fileName, 'report'),
    );
  }
}
