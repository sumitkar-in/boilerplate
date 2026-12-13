import { Module } from '@nestjs/common';
import { NumberingModule } from '../../core/numbering';
import { AccountingModule } from '../accounting';
import { InventoryModule } from '../inventory';
import { BillsController } from './bills.controller';
import { BillsService } from './bills.service';
import { GrnsController } from './grns.controller';
import { GrnsService } from './grns.service';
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
    RetailController,
  ],
  providers: [
    RetailSettingsService,
    BillsService,
    PurchasesService,
    GrnsService,
  ],
  exports: [RetailSettingsService],
})
export class RetailModule {}
