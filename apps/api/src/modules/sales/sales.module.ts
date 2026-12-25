import { Module } from '@nestjs/common';
import { NumberingModule } from '../../core/numbering';
import { AccountingModule } from '../accounting';
import { InventoryModule } from '../inventory';
import { NotificationsModule } from '../notifications/notifications.module';
import { RetailModule } from '../retail';
import { DocumentsService } from './documents.service';
import { PricingService } from './pricing.service';
import { RecurringService } from './recurring.service';
import { SalesController } from './sales.controller';

/**
 * Documents that agree a sale or purchase without posting it, and recurring invoices (ADR 0109). The schedule's
 * cron and processor are registered in WorkerModule.
 */
@Module({
  imports: [
    NumberingModule,
    AccountingModule,
    InventoryModule,
    RetailModule,
    NotificationsModule,
  ],
  controllers: [SalesController],
  providers: [DocumentsService, PricingService, RecurringService],
  exports: [RecurringService],
})
export class SalesModule {}
