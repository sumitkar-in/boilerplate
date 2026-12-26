import { RetailPostingSource } from './retail-posting-source';
import { SalesFactsService } from './sales-facts.service';
import { TenantsModule } from '../../core/tenants/tenants.module';
import { ReportSchedulesService } from './report-schedules.service';
import { CustomerMessagesService } from './customer-messages.service';
import { BullModule } from '@nestjs/bullmq';
import { PriceCsvController } from './price-csv.controller';
import { PriceCsvService } from './price-csv.service';
import { PRICE_CSV_QUEUE } from './jobs/price-csv.types';
import { BillFieldsService } from './bill-fields.service';
import { EmployeesModule } from '../employees';
import { DashboardService } from './dashboard.service';
import { SavedReportsService } from './saved-reports.service';
import { ConfigModule } from '@nestjs/config';
import { insightsConfig } from '../../core/config/insights.config';
import { AiModule } from '../../core/ai/ai.module';
import { AiReportsController } from './ai-reports.controller';
import { BillScanService } from './bill-scan.service';
import { AiReportsService } from './ai-reports.service';
import { InsightsController } from './insights.controller';
import { InsightsService } from './insights.service';
import { reportConfig } from '../../core/config/report.config';
import { ReportFactsService } from './report-facts.service';
import { ReportTablesController } from './report-tables.controller';
import { ReportTablesService } from './report-tables.service';
import { DiscountsController } from './discounts.controller';
import { DiscountsService } from './discounts.service';
import { ExchangeService } from './exchange.service';
import { UsersModule } from '../../core/users/users.module';
import { CashiersService } from './cashiers.service';
import { RegisterClaimService } from './register-claim.service';
import { RegisterController } from './register.controller';
import { RegisterService } from './register.service';
import { PaymentGatewayModule } from '../../core/adapters/payment/payment.module';
import { GatewayAccountsService } from './gateway-accounts.service';
import { PaymentLinksService } from './payment-links.service';
import { PaymentsController } from './payments.controller';
import { UpiService } from './upi.service';
import { SupplierRemindersService } from './supplier-reminders.service';
import { SuppliersController } from './suppliers.controller';
import { SuppliersService } from './suppliers.service';
import { LoyaltyService } from './loyalty.service';
import { PricesController } from './prices.controller';
import { PricesService } from './prices.service';
import { CustomersController } from './customers.controller';
import { CustomersService } from './customers.service';
import { Module } from '@nestjs/common';
import { ReceiptMatchProvider } from './receipt-match.provider';
import { NumberingModule } from '../../core/numbering';
import { AccountingModule } from '../accounting';
import { InventoryModule } from '../inventory';
import { NotificationsModule } from '../notifications/notifications.module';
import { BillsController } from './bills.controller';
import { BillsService } from './bills.service';
import { CRM_SYNC_QUEUE } from './cron/crm-sync.types';
import { CrmSyncController } from './crm-sync.controller';
import { CrmSyncService } from './crm-sync.service';
import { StoreHooksController } from './store-hooks.controller';
import { StoreOrdersService } from './store-orders.service';
import { StoresController } from './stores.controller';
import { StoresService } from './stores.service';
import { AdvancesService } from './advances.service';
import { BillingController } from './billing.controller';
import { BillingService } from './billing.service';
import { InvoiceSnapshotService } from './invoice-snapshot';
import { GrnsController } from './grns.controller';
import { GrnsService } from './grns.service';
import { PurchaseReturnsController } from './purchase-returns.controller';
import { PurchaseReturnsService } from './purchase-returns.service';
import { ReturnsService } from './returns.service';
import { SalesReturnsController } from './sales-returns.controller';
import { SalesReturnsService } from './sales-returns.service';
import { PurchasesController } from './purchases.controller';
import { PurchasesService } from './purchases.service';
import { RetailController } from './retail.controller';
import { RetailSettingsService } from './settings.service';

/** Simplified retail: counter bills, purchase entries and goods received notes (ADR 0101). */
@Module({
  imports: [
    ConfigModule.forFeature(reportConfig),
    ConfigModule.forFeature(insightsConfig),
    AiModule,
    BullModule.registerQueue({ name: PRICE_CSV_QUEUE }),
    BullModule.registerQueue({ name: CRM_SYNC_QUEUE }),
    NumberingModule,
    TenantsModule,
    AccountingModule,
    InventoryModule,
    NotificationsModule,
    PaymentGatewayModule,
    UsersModule,
    EmployeesModule,
  ],
  controllers: [
    ReportTablesController,
    InsightsController,
    AiReportsController,
    DiscountsController,
    GrnsController,
    PurchasesController,
    BillsController,
    BillingController,
    SalesReturnsController,
    PurchaseReturnsController,
    RetailController,
    CustomersController,
    SuppliersController,
    PaymentsController,
    RegisterController,
    PricesController,
    PriceCsvController,
    StoresController,
    CrmSyncController,
    StoreHooksController,
  ],
  providers: [
    RetailPostingSource,
    SalesFactsService,
    ReceiptMatchProvider,
    RetailSettingsService,
    BillFieldsService,
    PriceCsvService,
    CustomerMessagesService,
    ReportSchedulesService,
    BillsService,
    StoresService,
    CrmSyncService,
    StoreOrdersService,
    CustomersService,
    PricesService,
    SuppliersService,
    UpiService,
    RegisterClaimService,
    RegisterService,
    CashiersService,
    ExchangeService,
    ReportFactsService,
    InsightsService,
    AiReportsService,
    BillScanService,
    ReportTablesService,
    DashboardService,
    SavedReportsService,
    DiscountsService,
    GatewayAccountsService,
    PaymentLinksService,
    SupplierRemindersService,
    LoyaltyService,
    BillingService,
    AdvancesService,
    InvoiceSnapshotService,
    PurchasesService,
    GrnsService,
    ReturnsService,
    SalesReturnsService,
    PurchaseReturnsService,
  ],
  exports: [
    SalesFactsService,
    CrmSyncService,
    ReportSchedulesService,
    CustomerMessagesService,
    PricesService,
    RetailSettingsService,
    BillsService,
    PurchasesService,
    SupplierRemindersService,
    PaymentLinksService,
  ],
})
export class RetailModule {}
