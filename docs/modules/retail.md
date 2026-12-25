# Retail Module

Counter and POS billing, purchases, goods receipt, sales and purchase returns, day report. Feature key `retail`. Posts through Accounting and Inventory services.

- Status and gaps: [retail-checklist.md](retail-checklist.md)
- Decisions: [ADR 0101](../adr/0101-rt-01-retail-billing-posts-to-accounting.md) [0109](../adr/0109-rt-03-sales-documents-module.md), [0110](../adr/0110-rt-04-corrections-to-issued-invoices.md), and proposed [0108](../adr/0108-rt-02-tills-and-shifts.md), [0111](../adr/0111-rt-05-payment-gateway-port.md), [0112](../adr/0112-rt-06-offline-billing-deferred.md), [0113](../adr/0113-rt-07-business-entities-are-tenants-or-branches.md)
- Skills: `skills/retail-document`, `skills/retail-pos-cash`, `skills/add-payment-provider`

## Billing and sales documents

- Bills: line and bill discounts, coupons, numbering series, held bills (drafts), advances, reissue, full-page invoice, email.
- `sales` module (feature key `sales`): quotations, proforma invoices, sales orders, delivery challans, purchase orders and recurring invoices. None of them posts; converting to a bill or purchase does.
- Recurring invoices run in the worker on `SALES_RECURRING_CRON`.
- Not covered: partial fulfilment of orders, sending files over WhatsApp without the user (needs a WhatsApp Business provider account).
