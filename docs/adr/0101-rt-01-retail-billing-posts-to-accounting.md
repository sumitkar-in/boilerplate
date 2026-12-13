# ADR 0101: Retail billing posts to Accounting

Status: proposed

## Context

Small shops need a counter that bills, books supplier purchases and receives goods without learning Accounting and Inventory first. The books must stay right: a bill is a sale journal and a stock issue, and a purchase is a payable that stock later clears.

## Decision

- Module `retail` (prefix `retail_`, feature key `retail`, enabled for every tenant: `defaultEnabled` in `feature.json`, a core migration for existing tenants, and provisioning adds every default-enabled module). It uses Accounting and Inventory only through their exported services (`PostingService`, `InvoicesService`, `TaxService`, `AccountingSettingsService`, `StockService`).
- A counter bill is one transaction: one sale voucher (Dr each payment mode ledger, Cr the sales ledger per line net of tax, Cr the tax ledgers of the tax plan) through `PostingService.postWithin`, then a stock issue through `StockService.postWithin`. Any refusal (no stock, locked period, missing ledger) rolls back both, and nothing is left behind.
- The bill is paid in full at the counter: the payments must equal the total. Credit sales stay Accounting sales invoices.
- Prices are typed per line (items carry no price or tax code yet). Tax comes from the tax plan, read before the transaction. Amounts round once per line with the retail rounding mode (`retail_settings`, default declared in the table).
- A purchase entry is the supplier bill through `InvoicesService.purchase` inside the retail transaction, booking the items to the stock received not billed ledger (a liability, exempted from the item-nature check for that one ledger). Only stocked items may be bought this way.
- A GRN receives purchased goods through a stock receipt at the line cost (line amount over quantity, rounded half up to a minor unit); the stock journal then clears the same ledger. Over-receipt is refused (409). Rounding residue of an uneven unit cost stays in the ledger until the next receipt.
- A return takes the whole bill back: `PostingService.reverseWithin` and `StockService.reverseWithin` in one transaction; stock returns at the cost it left at. Posted bills are never edited.
- Every write takes an idempotency key and a request hash: the same request replays, a different one with the same key is refused. Documents are numbered through `NumberingService` (gapless).
- Printing uses the backend PDF engine (ADR 0102): bill (narrow receipt), purchase and GRN.

## Consequences

- Posting needs the accounting and inventory features and their setup (default chart, voucher types, base currency, sales ledger, payment modes); each missing piece returns 409 with a message.
- Partial returns, discounts, loyalty, and a default walk-in customer are not built.
- Tenants that existed before retail run `pnpm migrate:module retail`; roles come from core migration `0017`, the flag from `0018`.
