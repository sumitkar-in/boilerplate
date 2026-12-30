import { RatiosService } from './ratios.service';
import { ReportSchedulesController } from './report-schedules.controller';
import { ReportSchedulesService } from './report-schedules.service';
import { PostingSources } from './posting-sources';
import { AdvancePaymentService } from './advance-payment.service';
import { AdvanceRefundService } from './advance-refund.service';
import { BudgetAlertsService } from './budget-alerts.service';
import { IntegrationController } from './integration.controller';
import { IntegrationService } from './integration.service';
import { WithholdingReturnsController } from './withholding-returns.controller';
import { WithholdingReturnsService } from './withholding-returns.service';
import { GstSettlementController } from './gst-settlement.controller';
import { GstSettlementService } from './gst-settlement.service';
import { ItcController } from './itc.controller';
import { ItcService } from './itc.service';
import { Gstr2bController } from './gstr2b.controller';
import { Gstr2bService } from './gstr2b.service';
import { StatementLayoutsService } from './statement-layouts.service';
import { StatementColumnsService } from './statement-columns.service';
import { ApprovalCentreController } from './approval-centre.controller';
import { ApprovalCentreService } from './approval-centre.service';
import { DefaultsService } from './defaults.service';
import { AiModule } from '../../core/ai/ai.module';
import { ExpenseSuggestService } from './expense-suggest.service';
import { PartyExtrasService } from './party-extras.service';
import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { CrmModule } from '../crm';
import { CrmLeadConvertedHandler } from './events/crm-lead-converted.handler';
import { ChartController } from './chart.controller';
import { ChartService } from './chart.service';
import { AccountingService } from './accounting.service';
import { GroupsController } from './groups.controller';
import { GroupsService } from './groups.service';
import { LedgersController } from './ledgers.controller';
import { LedgersService } from './ledgers.service';
import { LedgerActionsService } from './ledger-actions.service';
import { VoucherTypesController } from './voucher-types.controller';
import { VoucherTypesService } from './voucher-types.service';
import { SeriesController } from './series.controller';
import { SeriesService } from './series.service';
import { AuditLogService } from '../../core/common/audit-log.service';
import { AgeingService } from './ageing.service';
import { AllocationsController } from './allocations.controller';
import { AllocationsService } from './allocations.service';
import { InvoicesController } from './invoices.controller';
import { InvoicesService } from './invoices.service';
import { FxController } from './fx.controller';
import { MsmeService } from './msme.service';
import { FxRevaluationService } from './fx-revaluation.service';
import { FxService } from './fx.service';
import { BillsController } from './bills.controller';
import { BillsService } from './bills.service';
import { BooksService } from './books.service';
import { PeriodsController } from './periods.controller';
import { PeriodsService } from './periods.service';
import { HsnCodesController, UqcController } from './tax-masters.controller';
import { HsnCodesService, UqcService } from './tax-masters.service';
import { YearCloseController } from './year-close.controller';
import { YearCloseService } from './year-close.service';
import { LockRequestsService } from './lock-requests.service';
import { PostingService } from './posting.service';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';
import { SettingsController } from './settings.controller';
import { AccountingSettingsService } from './settings.service';
import { VouchersController } from './vouchers.controller';
import { VoucherListService } from './voucher-list.service';
import { VouchersService } from './vouchers.service';
import { PartiesController } from './parties.controller';
import { TaxController } from './tax.controller';
import { TaxDocumentsService } from './tax-documents.service';
import { ReceiptMatchRegistry } from './register-match.registry';
import { PartyBalancesController } from './party-balances.controller';
import { PartyBalancesService } from './party-balances.service';
import { BillSettlementService } from './bill-settlement.service';
import { DraftDocumentsService } from './draft-documents.service';
import { EntriesController } from './entries.controller';
import { EntriesService } from './entries.service';
import { RecurringController } from './recurring.controller';
import { RecurringService } from './recurring.service';
import { PettyCashController } from './petty-cash.controller';
import { PettyCashService } from './petty-cash.service';
import {
  BudgetsController,
  CostTemplatesController,
} from './budgets.controller';
import { BudgetsService } from './budgets.service';
import { CostTemplatesService } from './cost-templates.service';
import { WriteOffsService } from './write-offs.service';
import { PaymentBatchesController } from './payment-batches.controller';
import { PaymentBatchesService } from './payment-batches.service';
import { NotificationsModule } from '../notifications';
import { OverdueRemindersService } from './overdue-reminders.service';
import { ProvisionService } from './provision.service';
import { BankSuggestionsService } from './bank-suggestions.service';
import { DashboardService } from './dashboard.service';
import { NotesController } from './notes.controller';
import { NotesService } from './notes.service';
import { RegistersController } from './registers.controller';
import { RegistersService } from './registers.service';
import { TaxService } from './tax.service';
import { WithholdingController } from './withholding.controller';
import { WithholdingService } from './withholding.service';
import { EinvoiceController } from './einvoice.controller';
import { EinvoiceService } from './einvoice.service';
import { InvoicePrintService } from './invoice-print.service';
import { TenantsModule } from '../../core/tenants/tenants.module';
import { GspModule } from '../../core/adapters/gsp/gsp.module';
import { GstReturnsService } from './gst-returns.service';
import { CostCentreReportsService } from './cost-centre-reports.service';
import { BankMatchingService } from './bank-matching.service';
import { BankReconciliationReportService } from './bank-reconciliation-report.service';
import { BankStatementsService } from './bank-statements.service';
import { ReconciliationsController } from './reconciliations.controller';
import { LedgerVerifyService } from './ledger-verify.service';
import { CashFlowService } from './cash-flow.service';
import { BranchReportsService } from './branch-reports.service';
import { AccountingCsvController } from './accounting-csv.controller';
import { AccountingCsvService } from './accounting-csv.service';
import { TallyExportService } from './tally-export.service';
import { ACCOUNTING_CSV_QUEUE } from './jobs/accounting-csv.types';
import { PartiesService } from './parties.service';
import { PartyCreditService } from './party-credit.service';
import { PartyOpeningService } from './party-opening.service';
import { PartyDetailsService } from './party-details.service';
import { TaxCodesController } from './tax-codes.controller';
import { TaxCodesService } from './tax-codes.service';
import { CostCentresController } from './cost-centres.controller';
import { CostCentresService } from './cost-centres.service';
import { BankAccountsController } from './bank-accounts.controller';
import { BankAccountsService } from './bank-accounts.service';
import { ReportExportService } from './report-export.service';
import { MulterModule } from '@nestjs/platform-express';
import { attachmentsConfig, type AttachmentsConfig } from '../../core/config';
import { AccountingAttachmentsController } from './attachments.controller';
import { AccountingAttachmentsService } from './attachments.service';
import { AccountingActivityController } from './activity.controller';
import { AccountingActivityService } from './activity.service';
import { UsersModule } from '../../core/users/users.module';
import { DraftApprovalService } from './draft-approval.service';
import { DraftApprovalHandler } from './events/draft-approval.handler';
import { VoucherDraftsController } from './voucher-drafts.controller';
import { DraftImportService } from './draft-import.service';
import { VoucherDraftsService } from './voucher-drafts.service';

@Module({
  // Accounting reaches CRM only through its public surface (CrmService) to link a converted lead's account.
  // The CSV consumer (jobs/accounting-csv.processor.ts) is registered by WorkerModule; the API only enqueues.
  imports: [
    UsersModule,
    NotificationsModule,
    AiModule,
    GspModule,
    TenantsModule,
    CrmModule,
    BullModule.registerQueue({ name: ACCOUNTING_CSV_QUEUE }),
    MulterModule.registerAsync({
      inject: [attachmentsConfig.KEY],
      useFactory: (config: AttachmentsConfig) => ({
        limits: { fileSize: config.maxBytes, files: 1 },
      }),
    }),
  ],
  controllers: [
    ApprovalCentreController,
    RegistersController,
    NotesController,
    PaymentBatchesController,
    PartyBalancesController,
    FxController,
    AccountingAttachmentsController,
    AccountingActivityController,
    VoucherDraftsController,
    EntriesController,
    RecurringController,
    PettyCashController,
    BudgetsController,
    CostTemplatesController,
    BankAccountsController,
    ReconciliationsController,
    CostCentresController,
    AccountingCsvController,
    TaxController,
    WithholdingController,
    EinvoiceController,
    TaxCodesController,
    PartiesController,
    ChartController,
    GroupsController,
    LedgersController,
    VoucherTypesController,
    SeriesController,
    SettingsController,
    PeriodsController,
    BillsController,
    AllocationsController,
    InvoicesController,
    ReportsController,
    VouchersController,
    YearCloseController,
    Gstr2bController,
    ItcController,
    GstSettlementController,
    WithholdingReturnsController,
    IntegrationController,
    ReportSchedulesController,
    HsnCodesController,
    UqcController,
  ],
  providers: [
    StatementLayoutsService,
    StatementColumnsService,
    ApprovalCentreService,
    DefaultsService,
    ExpenseSuggestService,
    ReportExportService,
    AccountingAttachmentsService,
    AccountingActivityService,
    DraftApprovalService,
    DraftApprovalHandler,
    VoucherDraftsService,
    DraftImportService,
    BankAccountsService,
    CostCentresService,
    CrmLeadConvertedHandler,
    TaxService,
    TaxDocumentsService,
    ReceiptMatchRegistry,
    RegistersService,
    NotesService,
    DashboardService,
    RatiosService,
    BankSuggestionsService,
    OverdueRemindersService,
    BudgetAlertsService,
    ReportSchedulesService,
    ProvisionService,
    PaymentBatchesService,
    DraftDocumentsService,
    EntriesService,
    PettyCashService,
    BudgetsService,
    CostTemplatesService,
    RecurringService,
    WriteOffsService,
    BillSettlementService,
    AdvanceRefundService,
    AdvancePaymentService,
    PartyBalancesService,
    GstReturnsService,
    Gstr2bService,
    ItcService,
    GstSettlementService,
    WithholdingReturnsService,
    IntegrationService,
    PostingSources,
    WithholdingService,
    EinvoiceService,
    InvoicePrintService,
    TaxCodesService,
    PartiesService,
    PartyDetailsService,
    PartyCreditService,
    PartyExtrasService,
    PartyOpeningService,
    AccountingCsvService,
    TallyExportService,
    BranchReportsService,
    CostCentreReportsService,
    CashFlowService,
    LedgerVerifyService,
    BankStatementsService,
    BankMatchingService,
    BankReconciliationReportService,
    SeriesService,
    VoucherTypesService,
    AuditLogService,
    PostingService,
    PeriodsService,
    YearCloseService,
    HsnCodesService,
    UqcService,
    LockRequestsService,
    BillsService,
    BooksService,
    AllocationsService,
    InvoicesService,
    FxService,
    FxRevaluationService,
    MsmeService,
    AgeingService,
    ReportsService,
    AccountingSettingsService,
    VouchersService,
    VoucherListService,
    AccountingService,
    ChartService,
    GroupsService,
    LedgersService,
    LedgerActionsService,
    // cron providers are registered below this line, one per generated job — see scripts/generators/generate-cron-job.js
  ],
  // Other modules access this module's data through AccountingService —
  // never by importing entities/ directly. See: skills/nestjs-module/SKILL.md
  exports: [
    PostingSources,
    RecurringService,
    OverdueRemindersService,
    BudgetAlertsService,
    ReportSchedulesService,
    DraftImportService,
    ReportExportService,
    TallyExportService,
    LedgersService,
    AccountingService,
    AccountingSettingsService,
    PostingService,
    AllocationsService,
    PartiesService,
    PartyCreditService,
    PartyExtrasService,
    BillsService,
    CostCentresService,
    HsnCodesService,
    UqcService,
    LedgerVerifyService,
    BankStatementsService,
    InvoicesService,
    TaxService,
    GstReturnsService,
    Gstr2bService,
    EinvoiceService,
    TaxDocumentsService,
    ReceiptMatchRegistry,
    RegistersService,
  ],
})
export class AccountingModule {}
