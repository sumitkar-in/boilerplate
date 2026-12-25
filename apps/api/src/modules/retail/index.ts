// Public surface of the retail module. Other modules import from here only.
export { RetailModule } from './retail.module';
export { BillsService } from './bills.service';
export { SalesFactsService, type SaleFact } from './sales-facts.service';
export { PurchasesService } from './purchases.service';
export {
  BillLineDto,
  BillPaymentDto,
  MAX_RETAIL_LINES,
} from './dto/retail.dto';
export { RetailSettingsService } from './settings.service';
export { SupplierRemindersService } from './supplier-reminders.service';
export { PaymentLinksService } from './payment-links.service';
export { needsApproval } from './approval';
export { PricesService } from './prices.service';
export { CustomerMessagesService } from './customer-messages.service';
