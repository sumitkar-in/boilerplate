import { Module, OnModuleInit } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { AuditLogService } from '../../core/common/audit-log.service';
import { NumberingModule } from '../../core/numbering';
import { StorageModule } from '../../core/storage/storage.module';
import { AccountingModule, InvoicesService } from '../accounting';
import { NotificationsModule } from '../notifications/notifications.module';
import { LowStockController } from './low-stock.controller';
import { LowStockService } from './low-stock.service';
import { StockVerifyService } from './cron/stock-verify.service';
import { StockJournalService } from './stock-journal.service';
import { CategoriesController } from './categories.controller';
import { CategoriesService } from './categories.service';
import { CountsController } from './counts.controller';
import { CountsService } from './counts.service';
import { DocumentsController } from './documents.controller';
import { InventoryCsvController } from './inventory-csv.controller';
import { InventoryCsvService } from './inventory-csv.service';
import { InventoryPort } from './inventory-port.service';
import { ItemHistoryController, ItemsController } from './items.controller';
import { ItemsService } from './items.service';
import { INVENTORY_CSV_QUEUE } from './jobs/inventory-csv.types';
import { ReportsController } from './reports.controller';
import { StockQueryService } from './stock-query.service';
import { LotsController } from './lots.controller';
import { LotsService } from './lots.service';
import { StockService } from './stock.service';
import { TransfersController } from './transfers.controller';
import { TransfersService } from './transfers.service';
import { UomsController } from './uoms.controller';
import { UomsService } from './uoms.service';
import { WarehousesController } from './warehouses.controller';
import { WarehousesService } from './warehouses.service';

@Module({
  imports: [
    NumberingModule,
    AccountingModule,
    StorageModule,
    NotificationsModule,
    BullModule.registerQueue({ name: INVENTORY_CSV_QUEUE }),
  ],
  controllers: [
    LotsController,
    InventoryCsvController,
    ItemsController,
    ItemHistoryController,
    CategoriesController,
    UomsController,
    WarehousesController,
    DocumentsController,
    CountsController,
    ReportsController,
    TransfersController,
    LowStockController,
  ],
  providers: [
    AuditLogService,
    ItemsService,
    CategoriesService,
    UomsService,
    WarehousesService,
    StockService,
    StockJournalService,
    StockQueryService,
    LotsService,
    CountsService,
    TransfersService,
    InventoryPort,
    InventoryCsvService,
    StockVerifyService,
    LowStockService,
    // cron providers are registered below this line, one per generated job — see scripts/generators/generate-cron-job.js
  ],
  // Retail takes stock out and in through this, inside its own transaction (ADR 0101).
  exports: [
    StockService,
    InventoryPort,
    CategoriesService,
    ItemsService,
    StockQueryService,
    StockVerifyService,
    LowStockService,
  ],
})
export class InventoryModule implements OnModuleInit {
  constructor(
    private readonly invoices: InvoicesService,
    private readonly stock: StockService,
  ) {}

  onModuleInit() {
    this.invoices.registerStockReturnHandler((tenant, tx, req) =>
      this.stock.postWithin(
        tenant,
        tx,
        'sales_return',
        {
          documentDate: req.documentDate,
          currency: req.currency,
          narration:
            req.narration ?? `Stock return for credit note ${req.noteNumber}`,
          idempotencyKey: req.idempotencyKey,
          lines: req.lines,
        },
        { type: 'accounting.credit_note', id: req.noteVoucherId },
      ),
    );
    this.invoices.registerPurchaseReturnHandler((tenant, tx, req) =>
      this.stock.postWithin(
        tenant,
        tx,
        'purchase_return',
        {
          documentDate: req.documentDate,
          currency: req.currency,
          narration:
            req.narration ?? `Stock return for debit note ${req.noteNumber}`,
          idempotencyKey: req.idempotencyKey,
          lines: req.lines,
        },
        { type: 'accounting.debit_note', id: req.noteVoucherId },
      ),
    );
  }
}
