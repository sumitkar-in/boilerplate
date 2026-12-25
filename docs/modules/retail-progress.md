# Retail checklist: progress

Source: [retail-checklist.md](retail-checklist.md) (ids match). Accounting and HRMS plans are out of scope.
Committed straight to `main`; pushed when build, lint, unit, full e2e, mobile type check and audit pass. Decisions: [DECISIONS.md](../architecture/DECISIONS.md).
Open rows are the unticked ones below.

## Phase A - Access and control

- [x] 11.3 Admin, manager and cashier roles
- [x] 11.5 Activity logs
- [x] 11.8 User login history
- [x] 11.9 Session management
- [x] 11.6 Invoice approval workflow

## Phase B - Documents and settings

- [x] 14.5 Invoice customisation
- [x] 14.7 Terms and conditions
- [ ] 14.8 Digital signature - picture done; cryptographic signing blocked: certificate
- [x] 14.9 Company logo and branding
- [x] 14.6 Custom fields
- [x] 14.10 Data import and export

## Phase C - Notifications (email first, then SMS and WhatsApp)

- [x] 12.1 Payment reminders
- [x] 12.2 Outstanding invoice reminders
- [x] 12.5 Invoice due-date alerts
- [x] 12.9 Automated payment receipts
- [x] 12.3 Automatic recurring billing (already built: 1.6)
- [x] 12.4 Low-stock notifications (already built: 3.11)
- [x] 12.10 Scheduled reports
- [ ] 12.6 + 13.1 WhatsApp notifications / WhatsApp Business API - deferred by the user; the channel adapter is ready for it (RT-17)
- [ ] 12.7 + 13.2 SMS notifications / SMS gateway

## Phase D - Integrations

- [x] 13.10 REST API and webhooks
- [ ] 13.4 Razorpay and payment gateways - blocked: credentials
- [ ] 13.5 Tally integration - export file built; needs an import into a real TallyPrime
- [ ] 13.6 Accounting software integration
- [ ] 13.9 Shopify and WooCommerce - built (ADR 0130); needs a real shop to try
- [ ] 13.11 Third-party CRM integration - HubSpot built (ADR 0131); needs a real account to try
- [ ] 2.11 + 13.7 E-invoicing integration / E-invoice and GST APIs
- [ ] 2.12 + 13.8 E-way bill generation / E-way bill APIs

## Phase E - Currency and operations

- [x] 14.13 Multi-currency support
- [x] 14.11 Automated backups
- [x] 14.12 Data restore

## Phase F - Analytics, AI and mobile

- [x] 15.5 Demand forecasting
- [x] 15.6 Smart inventory recommendations
- [x] 15.7 Fraud and unusual transaction detection
- [x] 15.1 AI-powered sales analytics
- [x] 15.8 AI business insights
- [x] 15.9 Natural language report generation
- [x] 15.2 AI invoice data extraction
- [x] 15.3 OCR-based purchase bill scanning
- [x] 15.4 Automated expense categorisation
- [x] 15.10 Mobile application
- [x] 15.12 Offline-first synchronisation

## Blocked or waiting

- 13.4: drivers built (ADR 0122); needs a real Razorpay or PayU account.

## Added after the plan: serial and IMEI tracking (ADR 0126)

- [x] Second IMEI, unit look-up and history
- [x] Scan to receive and sell; numbers on invoice and receipt
- [x] Transfers and stock counts by unit
- [ ] Mobile look-up with camera: built and type-checked, not tried on a device
