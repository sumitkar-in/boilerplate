import { ThrottlerModule } from '@nestjs/throttler';
import {
  JOB_CHANGES_QUEUE,
  JobChangesCron,
} from './modules/people/cron/job-changes.cron';
import { JobChangesCronProcessor } from './modules/people/cron/job-changes-cron.processor';
import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule } from '@nestjs/config';
import { configLoaders, validateEnv } from './core/config';
import { DatabaseModule } from './core/database/database.module';
import { EventsModule } from './core/events/events.module';
import { ApprovalsModule } from './core/approvals';
import { EventsRelayModule } from './core/events/events-relay.module';
import { PdfModule } from './core/pdf';
import { NumberingModule } from './core/numbering/numbering.module';
import { FeatureFlagsModule } from './core/feature-flags/feature-flags.module';
import { LoggingModule } from './core/logging/logging.module';
import { RedisModule } from './core/redis/redis.module';
import { AuditExportProcessor } from './core/audit/audit-export.processor';
import { AUDIT_EXPORT_QUEUE } from './core/audit/audit-export.types';
import { AuditLogService } from './core/common/audit-log.service';
import { StorageModule } from './core/storage/storage.module';
import { OrgModule } from './core/org';
import { AccountingModule } from './modules/accounting';
import {
  APPROVAL_REMINDERS_QUEUE,
  ApprovalRemindersCron,
  ApprovalRemindersProcessor,
} from './core/approvals/reminders.cron';
import {
  LEAVE_ACCRUAL_QUEUE,
  LeaveAccrualCron,
} from './modules/leave/cron/leave-accrual.cron';
import { LeaveAccrualCronProcessor } from './modules/leave/cron/leave-accrual-cron.processor';
import { TenantsModule } from './core/tenants/tenants.module';
import {
  AttendanceModule,
  DEVICE_IMPORT_QUEUE,
  DeviceImportProcessor,
} from './modules/attendance';
import {
  ATTENDANCE_DAYS_QUEUE,
  AttendanceDaysCron,
} from './modules/attendance/cron/attendance-days.cron';
import { AttendanceDaysProcessor } from './modules/attendance/cron/attendance-days.processor';
import { EmployeesModule } from './modules/employees/employees.module';
import { OverdueRemindersCron } from './modules/accounting/cron/overdue-reminders.cron';
import { OverdueRemindersCronProcessor } from './modules/accounting/cron/overdue-reminders-cron.processor';
import { OVERDUE_REMINDERS_QUEUE } from './modules/accounting/cron/overdue-reminders.types';
import { RecurringEntriesCron } from './modules/accounting/cron/recurring-entries.cron';
import { RecurringEntriesCronProcessor } from './modules/accounting/cron/recurring-entries-cron.processor';
import { RECURRING_ENTRIES_QUEUE } from './modules/accounting/cron/recurring-entries.types';
import { LedgerVerifyCron } from './modules/accounting/cron/ledger-verify.cron';
import { LedgerVerifyCronProcessor } from './modules/accounting/cron/ledger-verify-cron.processor';
import { LEDGER_VERIFY_QUEUE } from './modules/accounting/cron/ledger-verify.types';
import { TenantSweepService } from './core/scheduling/tenant-sweep.service';
import { Gstr2bService } from './modules/accounting/gstr2b.service';
import { AccountingCsvProcessor } from './modules/accounting/jobs/accounting-csv.processor';
import { ACCOUNTING_CSV_QUEUE } from './modules/accounting/jobs/accounting-csv.types';
import { CrmModule } from './modules/crm/crm.module';
import { CrmCsvProcessor } from './modules/crm/jobs/crm-csv.processor';
import { CRM_CSV_QUEUE } from './modules/crm/jobs/crm-csv.types';
import { InventoryModule } from './modules/inventory';
import { StockVerifyCron } from './modules/inventory/cron/stock-verify.cron';
import { StockVerifyCronProcessor } from './modules/inventory/cron/stock-verify-cron.processor';
import { STOCK_VERIFY_QUEUE } from './modules/inventory/cron/stock-verify.types';
import { InventoryCsvProcessor } from './modules/inventory/jobs/inventory-csv.processor';
import { INVENTORY_CSV_QUEUE } from './modules/inventory/jobs/inventory-csv.types';
import { DepartmentsModule } from './modules/departments/departments.module';
import { PeopleCsvProcessor } from './modules/people/jobs/people-csv.processor';
import { LeaveCsvProcessor } from './modules/leave/jobs/leave-csv.processor';
import { LEAVE_CSV_QUEUE } from './modules/leave/jobs/leave-csv.types';
import { PEOPLE_CSV_QUEUE } from './modules/people/jobs/people-csv.types';
import { LeaveModule } from './modules/leave/leave.module';
import { PeopleModule } from './modules/people';
import { PayrollModule } from './modules/payroll';
import {
  COMPLIANCE_REMINDER_QUEUE,
  ComplianceReminderCron,
} from './modules/payroll/cron/compliance-reminder.cron';
import { ComplianceReminderProcessor } from './modules/payroll/cron/compliance-reminder.processor';
import { PayrollCsvProcessor } from './modules/payroll/jobs/payroll-csv.processor';
import { PAYROLL_CSV_QUEUE } from './modules/payroll/jobs/payroll-csv.types';
import { EmployeeCsvProcessor } from './modules/employees/jobs/employee-csv.processor';
import { EMPLOYEE_CSV_QUEUE } from './modules/employees/jobs/employee-csv.types';
import { NotesSweepProcessor } from './modules/notes/jobs/notes-sweep.processor';
import { NOTES_SWEEP_QUEUE } from './modules/notes/jobs/notes-sweep.types';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { WebhooksProcessor } from './modules/notifications/jobs/webhooks.processor';
import { NotificationsProcessor } from './modules/notifications/jobs/notifications.processor';
import { NOTIFICATIONS_QUEUE } from './modules/notifications/jobs/notifications.types';
import { TaskReminderCron } from './modules/tasks/cron/task-reminder.cron';
import { DigestCron } from './modules/notifications/cron/digest.cron';
import { DigestCronProcessor } from './modules/notifications/cron/digest-cron.processor';
import { notificationConfig } from './core/config/notification.config';
import { DIGEST_QUEUE } from './modules/notifications/jobs/digest.types';
import { TaskPeopleService } from './modules/tasks/task-people.service';
import { TaskReminderProcessor } from './modules/tasks/cron/task-reminder.processor';
import { TaskRecurrenceCron } from './modules/tasks/cron/task-recurrence.cron';
import { TaskRecurrenceProcessor } from './modules/tasks/cron/task-recurrence.processor';
import { TASK_RECURRENCE_QUEUE } from './modules/tasks/cron/task-recurrence.types';
import { TASK_REMINDER_QUEUE } from './modules/tasks/cron/task-reminder.types';
import { TaskCsvProcessor } from './modules/tasks/jobs/task-csv.processor';
import { TASK_CSV_QUEUE } from './modules/tasks/jobs/task-csv.types';
import { TasksModule } from './modules/tasks/tasks.module';
import { OnboardingEventsModule } from './modules/onboarding/onboarding-events.module';
import { PerformanceEventsModule } from './modules/performance/performance-events.module';

import { RetailModule } from './modules/retail';
import { SalesModule } from './modules/sales';
import { RecurringInvoicesCron } from './modules/sales/cron/recurring-invoices.cron';
import { RecurringInvoicesProcessor } from './modules/sales/cron/recurring-invoices.processor';
import { SALES_RECURRING_QUEUE } from './modules/sales/cron/recurring.types';
import { LowStockCron } from './modules/inventory/cron/low-stock.cron';
import { LowStockProcessor } from './modules/inventory/cron/low-stock.processor';
import { LOW_STOCK_QUEUE } from './modules/inventory/cron/low-stock.types';
import { CrmSyncCron } from './modules/retail/cron/crm-sync.cron';
import { CrmSyncProcessor } from './modules/retail/cron/crm-sync.processor';
import { CRM_SYNC_QUEUE } from './modules/retail/cron/crm-sync.types';
import { ReportScheduleCron } from './modules/retail/cron/report-schedule.cron';
import { ReportScheduleProcessor } from './modules/retail/cron/report-schedule.processor';
import { REPORT_SCHEDULE_QUEUE } from './modules/retail/cron/report-schedule.types';
import { CustomerMessagesCron } from './modules/retail/cron/customer-messages.cron';
import { CustomerMessagesProcessor } from './modules/retail/cron/customer-messages.processor';
import { CUSTOMER_MESSAGE_QUEUE } from './modules/retail/cron/customer-messages.types';
import { PriceCsvProcessor } from './modules/retail/jobs/price-csv.processor';
import { PRICE_CSV_QUEUE } from './modules/retail/jobs/price-csv.types';
import { SupplierRemindersCron } from './modules/retail/cron/supplier-reminders.cron';
import { SupplierRemindersProcessor } from './modules/retail/cron/supplier-reminders.processor';
import { SUPPLIER_REMINDER_QUEUE } from './modules/retail/cron/supplier-reminders.types';
import { PaymentLinksCron } from './modules/retail/cron/payment-links.cron';
import { PaymentLinksProcessor } from './modules/retail/cron/payment-links.processor';
import { PAYMENT_LINK_QUEUE } from './modules/retail/cron/payment-links.types';

/**
 * Root module of the background worker process (worker.main.ts / the
 * docker "worker" service). Registers the queue consumers that must NOT
 * run inside the API process — heavy jobs like CSV export/import — while
 * reusing the same feature-module services the API uses.
 *
 * Add future processors here (one per heavy queue), never to the feature
 * module itself, so the API stays a pure producer.
 */
@Module({
  imports: [
    BullModule.registerQueue({ name: DIGEST_QUEUE }),
    ConfigModule.forFeature(notificationConfig),
    ConfigModule.forRoot({
      isGlobal: true,
      ignoreEnvFile: true,
      validate: validateEnv,
      load: configLoaders,
    }),
    FeatureFlagsModule,
    LoggingModule,
    DatabaseModule,
    EventsModule,
    ApprovalsModule,
    TenantsModule,
    // The worker serves no requests, but it builds modules whose controllers carry the throttler guard.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 1 }]),
    EventsRelayModule,
    NumberingModule,
    PdfModule,
    RedisModule,
    StorageModule,
    DepartmentsModule,
    EmployeesModule,
    OrgModule,
    CrmModule,
    AccountingModule,
    InventoryModule,
    PeopleModule,
    LeaveModule,
    AttendanceModule,
    PayrollModule,
    NotificationsModule,
    TasksModule,
    OnboardingEventsModule,
    PerformanceEventsModule,
    BullModule.registerQueue({ name: TASK_CSV_QUEUE }),
    BullModule.registerQueue({ name: TASK_REMINDER_QUEUE }),
    BullModule.registerQueue({ name: TASK_RECURRENCE_QUEUE }),
    BullModule.registerQueue({ name: SALES_RECURRING_QUEUE }),
    BullModule.registerQueue({ name: LOW_STOCK_QUEUE }),
    BullModule.registerQueue({ name: SUPPLIER_REMINDER_QUEUE }),
    BullModule.registerQueue({ name: PRICE_CSV_QUEUE }),
    BullModule.registerQueue({ name: CUSTOMER_MESSAGE_QUEUE }),
    BullModule.registerQueue({ name: REPORT_SCHEDULE_QUEUE }),
    BullModule.registerQueue({ name: CRM_SYNC_QUEUE }),
    BullModule.registerQueue({ name: PAYMENT_LINK_QUEUE }),
    BullModule.registerQueue(
      { name: EMPLOYEE_CSV_QUEUE },
      { name: DEVICE_IMPORT_QUEUE },
    ),
    BullModule.registerQueue({ name: CRM_CSV_QUEUE }),
    BullModule.registerQueue({ name: ACCOUNTING_CSV_QUEUE }),
    BullModule.registerQueue({ name: INVENTORY_CSV_QUEUE }),
    BullModule.registerQueue({ name: PEOPLE_CSV_QUEUE }),
    BullModule.registerQueue({ name: LEAVE_CSV_QUEUE }),
    BullModule.registerQueue({ name: PAYROLL_CSV_QUEUE }),
    BullModule.registerQueue({ name: STOCK_VERIFY_QUEUE }),
    BullModule.registerQueue({ name: AUDIT_EXPORT_QUEUE }),
    BullModule.registerQueue({ name: NOTES_SWEEP_QUEUE }),
    BullModule.registerQueue({ name: NOTIFICATIONS_QUEUE }),
    BullModule.registerQueue({ name: LEDGER_VERIFY_QUEUE }),
    BullModule.registerQueue({ name: OVERDUE_REMINDERS_QUEUE }),
    BullModule.registerQueue({ name: RECURRING_ENTRIES_QUEUE }),
    BullModule.registerQueue({ name: LEAVE_ACCRUAL_QUEUE }),
    BullModule.registerQueue({ name: ATTENDANCE_DAYS_QUEUE }),
    BullModule.registerQueue({ name: COMPLIANCE_REMINDER_QUEUE }),
    BullModule.registerQueue({ name: APPROVAL_REMINDERS_QUEUE }),
    BullModule.registerQueue({ name: JOB_CHANGES_QUEUE }),
    RetailModule,
    SalesModule,
  ],
  providers: [
    EmployeeCsvProcessor,
    DeviceImportProcessor,
    CrmCsvProcessor,
    AccountingCsvProcessor,
    Gstr2bService,
    AuditExportProcessor,
    AuditLogService,
    NotesSweepProcessor,
    NotificationsProcessor,
    WebhooksProcessor,
    TenantSweepService,
    LedgerVerifyCron,
    OverdueRemindersCron,
    RecurringEntriesCron,
    LeaveAccrualCron,
    AttendanceDaysCron,
    AttendanceDaysProcessor,
    ComplianceReminderCron,
    ComplianceReminderProcessor,
    LeaveAccrualCronProcessor,
    ApprovalRemindersCron,
    ApprovalRemindersProcessor,
    JobChangesCron,
    JobChangesCronProcessor,
    LedgerVerifyCronProcessor,
    OverdueRemindersCronProcessor,
    RecurringEntriesCronProcessor,
    InventoryCsvProcessor,
    PeopleCsvProcessor,
    LeaveCsvProcessor,
    PayrollCsvProcessor,
    StockVerifyCron,
    StockVerifyCronProcessor,
    TaskCsvProcessor,
    TaskReminderCron,
    DigestCron,
    DigestCronProcessor,
    TaskRecurrenceCron,
    TaskRecurrenceProcessor,
    TaskReminderProcessor,
    TaskPeopleService,
    RecurringInvoicesCron,
    RecurringInvoicesProcessor,
    LowStockCron,
    LowStockProcessor,
    SupplierRemindersCron,
    SupplierRemindersProcessor,
    PriceCsvProcessor,
    CustomerMessagesCron,
    CustomerMessagesProcessor,
    ReportScheduleCron,
    ReportScheduleProcessor,
    CrmSyncCron,
    CrmSyncProcessor,
    PaymentLinksCron,
    PaymentLinksProcessor,
  ],
})
export class WorkerModule {}
