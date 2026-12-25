# Retail and billing checklist

Status of the requested billing feature list, from a code survey (not a full review). `[x]` = seen in code; "Partial" and "Missing" stay unchecked.

Paths: `R` = `apps/api/src/modules/retail`, `A` = `.../modules/accounting`, `I` = `.../modules/inventory`, `C` = `apps/api/src/core`, `W` = `apps/web/src/modules/retail`.

Format: **ID** item (owner, phase). Phase `-` = already there.

## Known retail defects (phase 0)

- [x] **D1** Fixed. "No tax" is now sent as `null`; a code left out still takes the item default. The code used is stored on the line. E2e: retail-phase0.
- [x] **D2** Fixed. Free lines on bills, purchases and returns work; a document worth nothing is refused with 400. E2e: retail-phase0.
- [x] **D3** Fixed. Sales and purchase returns have a PDF (`GET :id/pdf`) and a button on the list. E2e checks the response, layout not reviewed by eye.
- [x] **D4** Fixed. A purchase return can take several lots of one line in one document ("Add lot"). Screen change, not exercised with serial stock.
- [x] **D5** Fixed. Writes and reads are limited to the user's branches; posting had no user check before. Counter, POS and purchase screens have a branch choice. E2e: retail-phase0.
- [x] **D6** Fixed. Optional purchase return variance ledger in Retail settings. Unset (default) behaves as before, so pick a ledger to clear the difference.
- [x] **D7** Fixed. A bill with every quantity returned shows "Returned".
- [x] **D8** Fixed. ADR 0101 updated.

## 1. Billing & Invoicing

- [x] **1.1** Create GST and non-GST invoices (retail, -) - GST and untaxed bills. Invoice says Tax invoice or Bill of supply. GST field rules not reviewed by an adviser.
- [x] **1.2** Customisable invoice templates (core, -) - Title, terms, footer, A4/A5, HSN and discount columns in Retail settings; company logo. One layout, not a template designer.
- [x] **1.3** Proforma invoices (retail or sales, -) - Sales, Proforma invoices (ADR 0109).
- [x] **1.4** Tax invoices and retail invoices (retail, -) - Narrow receipt and full-page invoice (`GET :id/invoice`). GST field rules not reviewed by an adviser.
- [x] **1.5** Credit notes and debit notes (accounting, -) - Sales and purchase returns in Retail; credit and debit note screens in Accounting.
- [x] **1.6** Recurring invoices (retail, -) - Sales, Recurring. Raised on credit by the worker; lot-tracked items are refused.
- [x] **1.7** Quotation and estimate generation (retail or sales, -) - Sales, Quotations.
- [x] **1.8** Convert quotations into invoices (retail or sales, -) - Convert to proforma, order, challan or bill; converted once.
- [x] **1.9** Delivery challans (retail or sales, -) - Delivery challan. It does not move stock; stock leaves with the bill.
- [x] **1.10** Sales order management (retail or sales, -) - Sales orders. A whole order converts at once; no partial fulfilment.
- [x] **1.11** Purchase order management (retail or sales, -) - Purchase orders, converted to a purchase. No partial receipt against an order.
- [x] **1.12** Multiple invoice numbering series (accounting, -) - Named series with their own prefix, chosen at the counter.
- [x] **1.13** Discount and coupon management (retail, -) - Line discount, bill discount and coupons (percent or amount, use limit).
- [x] **1.14** Partial and advance payments (retail, -) - Part-paid bills, advance receipts and matching them to bills.
- [x] **1.15** Invoice cancellation and editing (retail, -) - Posted bills are not edited: cancel by return, or reissue, which returns the old bill and posts the new one together (ADR 0110). Held bills and open sales documents are editable.
- [x] **1.16** PDF generation and printing (retail, -) - PDFs for receipts, invoices, returns, purchases, GRNs and sales documents. Layout not reviewed on paper.
- [x] **1.17** Email and WhatsApp invoice sharing (notifications, -) - Email with the PDF (needs Notifications on). WhatsApp: the device share sheet sends the PDF where the browser supports sharing files; otherwise a chat link with a message. No automatic sending (needs a WhatsApp Business provider account).

## 2. GST & Tax Management

- [x] **2.1** CGST, SGST and IGST calculation (accounting, -) - A tax engine and presets; counter shows Central and State split; between-state IGST preset in A/rules/presets/gst-sample.ts, not tried in retail UI
- [x] **2.2** GSTIN validation (accounting, 3) - Done: check digit on party, branch and company GSTIN; state match where set
- [x] **2.3** HSN/SAC code management (accounting, -) - A/tax-masters.controller.ts
- [x] **2.4** GST rate management (accounting, -) - A/tax.controller.ts tax-rates, retire; dated rates
- [x] **2.5** Reverse charge mechanism (accounting, 3) - Done: purchases, expenses and debit notes; own liability ledger optional. Outward reverse charge not built
- [x] **2.6** TDS and TCS calculation (accounting, 3) - Done: income-tax TDS on purchases and expenses on credit, TCS on sales; sample rates unverified. Counter bills and retail purchases carry no TDS/TCS
- [x] **2.7** GST-compliant invoice generation (retail, 3) - Done: rate per line, reverse charge statement, endorsement, 16-character numbers on counter bills; adviser review pending
- [x] **2.8** GST sales and purchase reports (accounting, 3) - Done: Accounting > GST returns, registers with CSV
- [x] **2.9** GSTR-1 report generation (accounting, 3) - Done: B2B, B2CL, B2CS, exports, notes, HSN summary as CSV (not the portal JSON)
- [x] **2.10** GSTR-3B summary (accounting, 3) - Done: summary boxes with CSV; advances and outward reverse charge not included
- [ ] **2.11** E-invoicing integration (accounting, 3) - Partial: INV-01 JSON download, provider port with a test driver, IRN and e-way bill cancel within the portal window; no real provider (needs a GSP account)
- [ ] **2.12** E-way bill generation (accounting, 3) - Partial: provider port and test driver; not tried with a real provider; no portal bulk-upload file (its official schema was not verified); consumer (B2C) goods that need an e-way bill are not offered (the official NIC schema page refuses automated reading, 403; needs the schema or a provider's API docs)
- [x] **2.13** Export and SEZ billing support (accounting, 3) - Done: supply type on party, LUT in tax settings, SEZ and export without tax under LUT

## 3. Product & Inventory Management

- [x] **3.1** Product and service catalogue (inventory, 3) - Goods and service items; a service sells at the counter with no stock move. Buying a service is booked as an expense in Accounting, not as a retail purchase
- [x] **3.2** Product categories and subcategories (inventory, 4) - Parent picker in the category form, cycles refused (`test/inventory-masters`). The item list does not yet roll subcategories up under a parent filter
- [x] **3.3** SKU and barcode management (inventory, -) - I/entities/item.ts barcode; searched in I/items.service.ts
- [x] **3.4** Stock tracking (inventory, -) - I/stock.service.ts
- [x] **3.5** Multiple units of measurement (inventory, -) - I/uoms.controller.ts
- [x] **3.6** Batch and serial number tracking (inventory, -) - I/lots.controller.ts, ADR 0103
  - ADR 0126: second IMEI, scan entry on receive and sell, numbers on prints, unit history, transfers and counts by unit, mobile look-up. Mobile camera scanning not tried on a device; barcode scanner hardware not tried.
- [x] **3.7** Expiry date management (inventory, -) - I/reports near-expiry
- [x] **3.8** Warehouse management (inventory, -) - I/warehouses.controller.ts
- [x] **3.9** Multiple store/branch inventory (inventory, 1b) - Stock on hand shows the branch and filters by it, within the user's branches; also under Retail
- [x] **3.10** Stock transfer between branches (inventory, -) - I/transfers.controller.ts
- [x] **3.11** Low-stock alerts (notifications, 5) - Daily worker job (`LOW_STOCK_CRON`) mails newly low items once, again after recovery; on/off and recipients in Inventory settings. Needs the Notifications module; levels are per item across all branches
- [x] **3.12** Stock adjustment (inventory, -) - I/documents adjustments, counts
- [x] **3.13** Purchase and stock inward management (retail, -) - R/purchases, R/grns
- [x] **3.14** Sales return and purchase return (retail, -) - R/sales-returns, R/purchase-returns
- [x] **3.15** Inventory valuation (inventory, -) - I/reports valuation, ADR 0098
- [x] **3.16** Stock movement history (inventory, -) - I/reports stock-ledger

## 4. Customer Management

- [x] **4.1** Customer database (accounting, -) - A/parties.controller.ts; quick add at counter
- [x] **4.2** Individual and business customer profiles (crm, 4) - Customer type on the party, asked at quick add, editable on Retail > Customers; a GSTIN means business. Older customers without one show "Not set"
- [x] **4.3** GSTIN and billing address management (accounting, 3) - GSTIN shape and check digit refused on create and change, tax-id history kept, address printed on the invoice
- [x] **4.4** Multiple shipping addresses (accounting, 2) - Kept per customer, chosen at counter and POS, printed as "Ship to". Place of supply does not change with it; a reissued or held bill asks for it again
- [x] **4.5** Customer credit limits (accounting, 1b) - Counter warns or refuses (Retail settings) on the unpaid part of a sale, under a lock on the customer. Recurring invoices that would be refused are not raised
- [x] **4.6** Customer outstanding balance (accounting, 1b) - Shown at counter and POS when a customer is picked, and on Retail > Customers
- [x] **4.7** Customer ledger (accounting, -) - A/reports ledger
- [x] **4.8** Payment history (accounting, 1b) - Retail > Customers: paid at the counter per bill, plus receipts, advances and credits (in the user's branches)
- [x] **4.9** Customer-specific pricing (retail, 4) - Dated price per item for a customer or a group (Retail > Special prices); applied at counter and POS to prices nobody typed, not to quotations or recurring invoices. ADR 0121
- [x] **4.10** Customer groups and segmentation (crm, 4) - One group per customer, used by special prices. No campaigns or reports by group
- [x] **4.11** Customer purchase history (retail, 1b) - Retail > Customers, limited to the user's branches
- [x] **4.12** Loyalty points and rewards (retail, 4) - Off by default; earn, redeem as a bill discount, lapse, reversed by returns. No liability is posted (ADR 0121)

## 5. Vendor & Supplier Management

- [x] **5.1** Supplier database (accounting, -) - A/parties (vendor kind)
- [x] **5.2** Supplier GSTIN management (accounting, 3) - A wrong check digit is refused on create and change
- [x] **5.3** Purchase bills and invoices (retail, -) - R/purchases.controller.ts
- [x] **5.4** Supplier payment tracking (accounting, 1b) - Retail > Suppliers: payments and credits per supplier. Payments are entered in Accounting
- [x] **5.5** Supplier outstanding reports (accounting, 1b) - Retail > Suppliers: balance per supplier and all unpaid bills, soonest due first; ageing stays in Accounting reports
- [x] **5.6** Vendor ledger (accounting, -) - A/reports ledger
- [x] **5.7** Purchase returns (retail, -) - R/purchase-returns (same as section 3)
- [x] **5.8** Debit and credit adjustments (accounting, -) - A/invoices returns, A/vouchers
- [x] **5.9** Supplier payment reminders (notifications, 5) - Daily email to the shop's own staff (`SUPPLIER_REMINDER_CRON`) for bills due soon, each once; off by default. Nothing is sent to suppliers

## 6. Payment Management

- [x] **6.1** Cash, card, UPI and bank payments (retail, -) - Payment modes have a type and each payment an optional transaction reference. Card and bank money is recorded, not processed
- [x] **6.2** Multiple payment methods (retail, -) - R payment-modes
- [x] **6.3** Payment gateway integration (core adapter, -) - Razorpay and PayU drivers, keys sealed per company, status by polling, no webhook (ADR 0122). **Not tried with a real account**
- [x] **6.4** QR code payments (retail, -) - UPI QR and intent link from the company's UPI ID at the counter and on credit bills; the cashier confirms receipt by hand
- [x] **6.5** Payment link generation (retail, -) - For what a credit bill still owes; a paid link is booked once and matched to the bill. **Not tried with a real account**
- [x] **6.6** Split payments (retail, -) - CreateBillDto payments[] (R/dto/retail.dto.ts)
- [x] **6.7** Partial payments (retail, -) - Unpaid part posts to receivable (R/bills.service.ts)
- [x] **6.8** Advance payment tracking (retail, -) - Retail > Advances: take, list and apply to credit bills
- [x] **6.9** Refund management (retail, -) - R/sales-returns refunds by mode
- [x] **6.10** Payment reconciliation (accounting, -) - A/reconciliations (bank statements); no gateway reconciliation
- [x] **6.11** Bank account management (accounting, -) - A/bank-accounts
- [x] **6.12** Cash register management (retail, -) - Retail > Cash register: float, cash in and out, cash sales and refunds per cashier; optional rule that cash needs an open register
- [x] **6.13** Day-end cash closing (retail, -) - Counted cash against expected; the difference posts to the short and over ledger and the session is then fixed. Day report gives the rest

## 7. Accounting & Finance

- [x] **7.1** Chart of accounts (accounting, -) - A/chart.controller.ts
- [x] **7.2** General ledger (accounting, -) - A/ledgers, A/reports ledger
- [x] **7.3** Accounts receivable (accounting, -) - A/allocations, ageing
- [x] **7.4** Accounts payable (accounting, -) - A/allocations, ageing
- [x] **7.5** Income and expense tracking (accounting, -) - A/invoices expenses, profit-loss
- [x] **7.6** Journal entries (accounting, -) - A/vouchers
- [x] **7.7** Contra entries (accounting, -) - A/voucher-types defaults contra voucher (A/rules/presets/voucher-types-default.ts)
- [x] **7.8** Cash book (accounting, 1b) - Accounting > Cash book: ledgers under the cash group, with running balance, branch and date filters
- [x] **7.9** Bank book (accounting, 1b) - Accounting > Bank book: ledgers under the bank group and linked bank accounts
- [x] **7.10** Trial balance (accounting, -) - A/reports trial-balance
- [x] **7.11** Profit and loss statement (accounting, -) - A/reports profit-loss
- [x] **7.12** Balance sheet (accounting, -) - A/reports balance-sheet
- [x] **7.13** Cash flow statement (accounting, -) - A/reports cash-flow
- [x] **7.14** Financial year management (accounting, -) - A/year-close
- [x] **7.15** Outstanding and ageing reports (accounting, -) - A/reports ageing

## 8. Point of Sale (POS)

- [x] **8.1** Fast billing interface (retail, -) - W/pages/CounterPage.tsx, PosPage.tsx
- [x] **8.2** Barcode scanner support (retail, 1b) - A scan adds the exact barcode or SKU on the counter and POS, with or without the search box focused. **Not tried with a real scanner**
- [x] **8.3** Thermal printer integration (retail, 1b) - ESC/POS over serial, Bluetooth serial or USB from Chrome or Edge; PDF receipt otherwise. **Not tried on a printer**
- [x] **8.4** Cash drawer integration (retail, 1b) - Kick through the printer after a new cash bill or cash refund, and by hand during a shift. **Not tried with a drawer**
- [x] **8.5** Multiple payment options (retail, -) - See section 6
- [x] **8.6** Hold and resume bills (retail, 1a) - Held on the server, on both billing screens, with an optional name
- [x] **8.7** Park orders (retail, 1a) - Same feature as hold and resume
- [x] **8.8** Refunds and exchanges (retail, 1b) - Exchange in one step from the return dialog: return and new bill post together; only the difference is money. Needs the return right
- [x] **8.9** Discount management (retail, 4) - Limits by role (none by default), measured against the standard or special price; a manager approves one bill from their own login
- [x] **8.10** Multiple POS terminals (retail, 1a) - Named terminals per branch; a shift is opened on one and the machine remembers it
- [x] **8.11** Offline billing support (retail, 7) - ADR 0123: a connection lost while the page is open; walk-in, fully paid, simple sales are queued and billed on reconnect. Not across a reload. **Not tried by cutting a real network**; GST treatment needs an accountant
- [x] **8.12** Shift management (retail, 1a) - The cash register session is the shift; every bill, return and advance of the cashier is stamped to it
- [x] **8.13** Cashier-wise sales tracking (retail, 1a) - Retail > Cash register: bills, sales, returns handled and short or over per cashier

## 9. Reports & Analytics

- [x] **9.1** Daily, weekly and monthly sales reports (retail, -) - Reports > Sales grouped by day, week or month
- [x] **9.2** Purchase reports (retail, -) - Reports > Purchases by period, product, category, supplier or branch
- [x] **9.3** GST reports (accounting, -) - GSTR-1, GSTR-3B and GST registers under Accounting (section 2)
- [x] **9.4** Product-wise sales (retail, -) - Sales grouped by product, with quantity
- [x] **9.5** Category-wise sales (retail, -) - Sales grouped by category
- [x] **9.6** Customer-wise sales (retail, -) - Sales grouped by customer
- [x] **9.7** Branch-wise sales (retail, -) - Sales grouped by branch, or narrowed to one
- [x] **9.8** Profit margin analysis (retail, -) - Cost and margin from stock value, for approvers. Items sold without stock carry no cost
- [x] **9.9** Tax collection reports (accounting, -) - Reports > Tax collected: by component and rate, from posted tax lines
- [x] **9.10** Payment mode reports (retail, -) - Reports > Payment modes: received, refunded and net, advances included
- [x] **9.11** Inventory valuation reports (inventory, -) - I/reports valuation
- [x] **9.12** Stock movement reports (inventory, -) - I/reports stock-ledger
- [x] **9.13** Outstanding payment reports (accounting, -) - A/reports ageing
- [x] **9.14** Cash flow reports (accounting, -) - A/reports cash-flow
- [x] **9.15** Custom report builder (retail, -) - Up to three groupings, chosen figures, branch and name filters, saved reports (ADR 0124). Built in retail, not BPQL
- [x] **9.16** Excel, CSV and PDF export (retail, -) - Every report in section 9 exports to all three

## 10. Multi-Branch & Business Management

- [x] **10.1** Multiple business entities (core, -) - Companies group branches (ADR 0125): own name, GSTIN and printed header; P&L, trial balance and balance sheet per company and combined. Shared chart, parties, items and numbering; no inter-company eliminations; UPI and gateway for the main company only
- [x] **10.2** Multiple branches and outlets (core, -) - C/org
- [x] **10.3** Centralised dashboard (core, -) - Home page: sales today and this month, bills, purchases, sales by branch, top products
- [x] **10.4** Branch-wise billing (retail, -) - Branch chosen on counter, POS and purchases; branch column and filter on bills, purchases, GRNs, returns and advances
- [x] **10.5** Centralised inventory (inventory, -) - I/ across warehouses
- [x] **10.6** Inter-branch stock transfers (inventory, -) - I/transfers (same as section 3)
- [x] **10.7** Branch-specific pricing (retail, -) - Retail > Prices with a branch; customer, then group, then branch price. Applied on counter and POS and to discount limits
- [x] **10.8** Branch-wise tax configuration (accounting, -) - Branch jurisdiction and GSTIN drive bill tax and GST returns per registration
- [x] **10.9** Consolidated financial reports (accounting, -) - Accounting > By branch: profit and loss, trial balance, balance sheet, with total. Branches of one tenant
- [x] **10.10** Branch-level permissions (core, 1b) - Code: user branch access (ADR 0092) applied to retail reads and writes
- [x] **10.11** Employee and cashier management (core, -) - Cashier column and filter on bills; cashier report shows the employee with the same email

## 11. User & Access Management

- [x] **11.1** Role-based access control (core, -) - C/rbac, retail:* permissions
- [x] **11.2** Custom user roles (core, -) - C/rbac tenant roles
- [x] **11.3** Admin, manager and cashier roles (core, -) - Seeded Cashier preset; assign it in Settings > Members. Admin covers the manager role
- [x] **11.4** Permission-based modules (core, -) - Feature flags and permissions
- [x] **11.5** Activity logs (core, 1b) - Audit trail records every signed-in write with outcome and field names; retail verified (retail-returns e2e); Settings, Audit trail
- [x] **11.6** Invoice approval workflow (retail, 4) - Retail settings sets the amount; larger bills need an approved sales document (shared approvals engine) or the approve permission; an edit voids the approval
- [x] **11.7** Audit trail (core, -) - C/audit list, verify, export
- [x] **11.8** User login history (core, 5) - Settings, Security: your own sign-ins and refusals; owners and admins see the workspace; login_events
- [x] **11.9** Session management (core, 5) - Settings, Security: list of signed-in sessions, sign one or all others out

## 12. Notifications & Automation

- [x] **12.1** Payment reminders (retail, -) - Daily email to customers with overdue bills, again every set number of days (Retail settings; off by default; customers with an email). Email only
- [x] **12.2** Outstanding invoice reminders (retail, -) - Same email as 12.1: lists every overdue bill and what is still owed
- [x] **12.3** Automatic recurring billing (retail, 5) - Same feature as 1.6: Sales, Recurring, raised by the worker
- [x] **12.4** Low-stock notifications (notifications, 5) - Same feature as 3.11: daily mail of newly low items; Inventory settings
- [x] **12.5** Invoice due-date alerts (retail, -) - One email per bill a set number of days before it falls due; off by default
- [ ] **12.6** WhatsApp notifications (notifications, 5) - Missing. Needs provider account
- [ ] **12.7** SMS notifications (notifications, 5) - Missing. Needs provider account
- [x] **12.8** Email notifications (notifications, -) - Platform and tenant SMTP adapters; retail sends customer dues, receipts and supplier reminders (12.1, 12.9, 5.9)
- [x] **12.9** Automated payment receipts (retail, -) - Email for each receipt or advance recorded from the day it is switched on; money taken on the bill at the counter gets the invoice, not a second receipt
- [x] **12.10** Scheduled reports (retail, -) - A saved report emailed daily, weekly or monthly (PDF, Excel or CSV) to the person who scheduled it, built with their rights and branches. Retail reports only; needs Notifications

## 13. Integrations

- [ ] **13.1** WhatsApp Business API (notifications, 6) - Missing
- [ ] **13.2** SMS gateway (notifications, 6) - Missing
- [x] **13.3** Email services (notifications, -) - SMTP adapters (ADR 0107)
- [ ] **13.4** Razorpay and payment gateways (retail, 6) - Same adapter as 6.3 (Razorpay, PayU). Blocked: credentials, not tried with a real account
- [ ] **13.5** Tally integration (accounting, 6) - Partial: Day book > Export for Tally writes an XML file of the ledgers, groups and vouchers in a date range. **Not imported into a real TallyPrime**; no import from Tally and no live sync
- [ ] **13.6** Accounting software integration (accounting, 6) - Partial: CSV import and export, and the Tally file of 13.5; no live connection to any accounting package
- [ ] **13.7** E-invoice and GST APIs (accounting, 3) - Partial: provider port, test driver and IRN cancel (see 2.11); no live GSP or IRP connection, which needs a GSP account
- [ ] **13.8** E-way bill APIs (accounting, 3) - Partial: provider port, test driver and e-way bill cancel (see 2.12); no live connection, which needs a GSP account or NIC API access
- [ ] **13.9** Shopify and WooCommerce (core, 6) - Built (ADR 0130): signed order webhooks, Retail > Online orders, billed by a person. Orders in only; **not tried with a real shop**
- [x] **13.10** REST API and webhooks (core, 6) - REST with OpenAPI; company API keys (ADR 0127); signed outbound webhooks for listed events with retries and a delivery log (Settings > Webhooks; needs Notifications). No inbound webhooks yet: they come with the integration that needs them
- [ ] **13.11** Third-party CRM integration (crm, 6) - Built (ADR 0131): customers with an email sent to HubSpot, one way (Retail > Settings). **Not tried with a real account**

## 14. Settings & Administration

- [x] **14.1** Business profile management (core, -) - C/org company profile
- [x] **14.2** GST and tax configuration (accounting, -) - A tax settings, ledger map, credit rules
- [x] **14.3** Financial year settings (accounting, -) - A/year-close start-month
- [x] **14.4** Currency configuration (accounting, -) - A settings base-currency
- [x] **14.5** Invoice customisation (core, 3) - Retail settings: title, footer, paper size, HSN and discount columns, terms; brand colour and logo from Branding
- [x] **14.6** Custom fields (core, 4) - Retail settings defines text, number, date or list fields; asked at the counter and POS; kept on the bill and printed. Bills only
- [x] **14.7** Terms and conditions (core, 3) - Separate terms for invoice, till receipt, and quotations and orders
- [ ] **14.8** Digital signature (core, 3) - Signature picture and signatory name print on the invoice. Cryptographic PDF signing not built: blocked, needs a signing certificate
- [x] **14.9** Company logo and branding (core, 3) - Logo and colour on every PDF; logo on the till receipt PDF can be switched off (thermal ESC/POS prints text only)
- [x] **14.10** Data import and export (core, 1b) - Special prices import and export as CSV (worker); items, item categories, opening stock and stock on hand in Inventory (buttons on those lists), parties and journals in Accounting; every report exports
- [x] **14.11** Automated backups (ops, ops) - `scripts/database/backup.sh`, run daily by the optional `backup` compose service: database and local uploads, checksummed, old ones pruned. On the same machine, unencrypted; S3 files not included
- [x] **14.12** Data restore (ops, ops) - `scripts/database/restore.sh` restores into a new database only (README). Tried once on the development database. Whole database, not one company
- [x] **14.13** Multi-currency support (accounting, 7) - Sales and purchase invoices and their payments in another currency at a typed rate, books in the base currency, exchange gain or loss booked (ADR 0129). Not included: GST or e-invoice details, credit and debit notes, revaluation, a rate table, foreign counter sales

## 15. Advanced Features

- [x] **15.1** AI-powered sales analytics (ai, 7) - Retail > Insights: last 30 days against the 30 before and top products, worked out in code; with AI on, a local model puts them in words, dropped if it writes a number of its own
- [x] **15.2** AI invoice data extraction (ai, 7) - Retail > Purchases > New > Scan a bill: supplier, bill number, date and lines pre-fill the form; a value the bill does not show is dropped; nothing is saved by itself. Needs `AI_ENABLED`
- [x] **15.3** OCR-based purchase bill scanning (ai, 7) - `tesseract` in the AI service reads a PNG or JPEG photo of one page. No PDF; English only; tried on a rendered bill, not on a real photograph
- [x] **15.4** Automated expense categorisation (ai, 7) - Accounting > Documents > Expense: "Suggest account for …" picks the account from what similar descriptions were booked to, else asks the local model when `AI_ENABLED`. A suggestion; the user posts
- [x] **15.5** Demand forecasting (ai, 7) - Retail > Insights: weekly sales rate per item from recent weeks, newer weeks weighing more. A statistical estimate, no AI model and no seasonality
- [x] **15.6** Smart inventory recommendations (ai, 7) - Retail > Insights: days of stock left, what to reorder and how much, what is not selling
- [x] **15.7** Fraud and unusual transaction detection (ai, 7) - Retail > Insights, for approvers: large discounts, outsized and repeated bills, same-day returns, cashiers with many returns. Fixed rules that flag for review, not an AI model
- [x] **15.8** AI business insights (ai, 7) - The same summary, with the demand, reorder and unusual-bill views of 15.5-15.7. The model only words figures; it advises nothing of its own
- [x] **15.9** Natural language report generation (ai, 7) - Retail > Insights > Ask for a report: a local model picks the report, grouping and period; the report runs with the reader's own rights. Needs `AI_ENABLED`. In a five-question trial `gemma2` got all right, `qwen3:0.6b` three
- [x] **15.10** Mobile application (mobile, 7) - Expo app, Retail: walk-in sale paid in full by cash, card or bank, item search and barcode scan, today's figures and recent bills, with a branch choice. No customers, discounts, returns or batch and serial items. English only. Android bundle builds; **not run on a device or emulator**
- [x] **15.11** Cloud-based access (core, -) - Web app, container deployment
- [x] **15.12** Offline-first synchronisation (mobile, 7) - Mobile keeps the item list and unsent sales on the device and sends them when the server answers (ADR 0123 rules). Sign in once while connected; the app then opens without one. Reports and bill history need a connection. Not tried on a device
