import { Module } from '@nestjs/common';
import { NumberingModule } from '../../core/numbering';
import { AccountingModule } from '../accounting';
import { InventoryModule } from '../inventory';
import { BillsController } from './bills.controller';
import { BillsService } from './bills.service';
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
  imports: [NumberingModule, AccountingModule, InventoryModule],
  controllers: [
    GrnsController,
    PurchasesController,
    BillsController,
    SalesReturnsController,
    PurchaseReturnsController,
    RetailController,
  ],
  providers: [
    RetailSettingsService,
    BillsService,
    PurchasesService,
    GrnsService,
    ReturnsService,
    SalesReturnsService,
    PurchaseReturnsService,
  ],
  exports: [RetailSettingsService],
})
export class RetailModule {}
