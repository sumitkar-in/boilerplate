# ADR 0101: Retail billing posts to Accounting

Status: proposed

## Context

Small shops need a counter that bills, books supplier purchases and receives goods without learning Accounting and Inventory first. The books must stay right: a bill is a sale journal and a stock issue, and a purchase is a payable that stock later clears.

## Decision

- Module `retail` (prefix `retail_`, feature key `retail`, enabled for every tenant: `defaultEnabled` in `feature.json`, a core migration for existing tenants, and provisioning adds every default-enabled module). It uses Accounting and Inventory only through their exported services (`PostingService`, `InvoicesService`, `TaxService`, `AccountingSettingsService`, `StockService`).
- A counter bill is one transaction: one sale voucher (Dr each payment mode ledger, Cr the sales ledger per line net of tax, Cr the tax ledgers of the tax plan) through `PostingService.postWithin`, then a stock issue through `StockService.postWithin`. Any refusal (no stock, locked period, missing ledger) rolls back both, and nothing is left behind.
- A walk-in bill is paid in full at the counter. A bill with a customer may be part-paid or on credit; the unpaid part is a receivable of that customer. A bill or purchase worth nothing is refused.
- A line's tax code left out means the item's default; `null` means no tax. The code used is stored on the line.
- Prices are typed per line (items carry no price or tax code yet). Tax comes from the tax plan, read before the transaction. Amounts round once per line with the retail rounding mode (`retail_settings`, default declared in the table).
- A purchase entry is the supplier bill through `InvoicesService.purchase` inside the retail transaction, booking the items to the stock received not billed ledger (a liability, exempted from the item-nature check for that one ledger). Only stocked items may be bought this way.
- A GRN receives purchased goods through a stock receipt at the line cost (line amount over quantity, rounded half up to a minor unit); the stock journal then clears the same ledger. Over-receipt is refused (409). Rounding residue of an uneven unit cost stays in the ledger until the next receipt.
- A return takes the whole bill back: `PostingService.reverseWithin` and `StockService.reverseWithin` in one transaction; stock returns at the cost it left at. Posted bills are never edited.
- Every write takes an idempotency key and a request hash: the same request replays, a different one with the same key is refused. Documents are numbered through `NumberingService` (gapless).
- Printing uses the backend PDF engine (ADR 0102): bill (narrow receipt), purchase and GRN.

## Amendment: line discounts and item-by-item returns

- A bill or purchase line may carry a discount (money off the whole line), taken after the line amount is rounded and before tax.
- A sales or purchase return is its own immutable document (`retail_returns`) linked to the bill or purchase; the original is not edited. Value and tax go back as a cumulative share of what the original voucher recorded, so partial returns add up exactly and keep the rate then in force.
- A sales return posts a credit note (money handed back from a payment mode, up to what was paid, else credited to the customer account) and restocks at the cost the goods left at. A purchase return posts a debit note (supplier payable against stock received not billed and input tax) and issues the stock at its current cost. With a purchase return variance ledger set (`retail_settings`), the clearing ledger is credited with the stock value and the difference to the purchase cost goes to the variance ledger in the same voucher; without it the difference stays in the clearing ledger.
- A return worth nothing (free goods) posts no voucher, except a purchase return with a variance ledger set: it moves the stock value from the clearing ledger to the variance ledger.
- A user limited to some branches (ADR 0092) must name one of them on a bill or purchase, and sees and returns only documents of their branches.
- Only received goods can be sent back to a supplier. A bill with item returns can no longer be taken back whole.

## Consequences

- Posting needs the accounting and inventory features and their setup (default chart, voucher types, base currency, sales ledger, payment modes); each missing piece returns 409 with a message.
- Loyalty, bill-level discounts and a default walk-in customer are not built.
- Tenants that existed before retail run `pnpm migrate:module retail`; roles come from core migration `0017`, the flag from `0018`.
