# ADR 0129: Foreign-currency documents on base-currency books

Status: accepted (approach signed off as RT-11; exclusions recorded as RT-28)

## Context

Books are single-currency and `PostingService` refuses any voucher not in the base currency. Businesses still
invoice and pay in other currencies.

## Options considered

1. Multi-currency ledgers and vouchers. Changes every report, constraint and allocation rule. Rejected.
2. Books stay in the base currency; a document remembers its foreign amount and rate. Chosen.

## Decision

- `ac_fx_documents` (one per posted invoice voucher) and `ac_fx_settlements` (one per payment voucher) hold the
  foreign amounts. Vouchers, bills and allocations stay in the base currency, so their rules are unchanged.
- The rate (base units per one foreign unit) is entered on each document and payment, kept as exact decimal text.
- Each line is converted and rounded once; the party line is their sum, so the voucher balances by construction.
- A payment clears the bill at its carried base value in proportion to the foreign amount paid, the last payment
  taking the remainder. The difference from the money moved goes to the realised exchange gain/loss ledger in the
  same voucher.
- A foreign bill is settled only this way: ordinary allocation is refused for it.
- Undo a payment by reversing its allocation, then its voucher. Foreign outstanding is derived, never stored.
  A foreign payment's voucher can never be allocated to another bill.
- The invoice voucher's narration names the foreign amount and rate, so its PDF shows them.

## Left out

Tax codes, withholding and stock on foreign documents (export under LUT and import with customs duty are entered
as before), credit and debit notes against foreign bills, period-end revaluation of open balances (unrealised
gain or loss), a rate table, and foreign retail counter sales.

## Consequences

Foreign documents carry no GST details, so they do not appear in GST returns or e-invoices. A foreign bill cannot
be partly credited or written off: it is paid, or its voucher is reversed. Ageing, statements and the lines of the
voucher PDF show base amounts.
