# ADR 0100: Fixed assets, finance core

Status: proposed

## Context

`docs/modules/ASSETS.md` describes a large pack (tagging, RFID, custody, maintenance, audits, consumables, licences). The books need only the finance part first: a register, depreciation and disposal that post to Accounting.

## Decision

- Module `assets` (prefix `assets_`, own feature key). It posts only through the exported `PostingService` and reads settings through `AccountingSettingsService`; it imports no Accounting internals. Posting needs the `accounting` feature: a run or a disposal returns 409 without it.
- Categories carry the depreciation profile (straight line with a life in months, or written down value with a yearly rate in basis points, plus a salvage share) and the three ledgers: asset, accumulated depreciation, depreciation expense. An asset copies the profile when it is created, so a later category edit leaves existing assets alone.
- Capitalising only puts a draft into service from a start date. Its cost is already in the asset ledger (purchase voucher or opening balance); the module does not post it again.
- A depreciation run depreciates every asset in service through a day and posts one journal per branch and currency (Dr expense, Cr accumulated depreciation) dated that day through the posting service, so period locks apply. Runs only go forward. Everything is one transaction: a refusal leaves no run, no lines and no voucher.
- Amounts are integer minor units. Straight line takes the share of the days of the life that have passed from the total, so the periods add up to exactly cost less salvage. Written down value takes the opening book value times the yearly rate for the days in the period over the days in that year, rounded once with the tenant rounding mode (`assets_settings.rounding_mode`, default declared in the table), and never goes below salvage.
- A disposal adds the depreciation from the last run to the disposal day in its own journal, then credits the cost, debits the accumulated depreciation and the proceeds, and books the difference to the gain or loss ledger (`assets_settings`). A disposed asset is read-only. Runs, lines and disposals are append-only (triggers).
- Not built here: tagging and RFID, custody, transfers, maintenance, audits, coverage, consumables, licences, events to HRMS and Tasks, per-asset book and tax books, impairment, component depreciation, and loans, mortgages and deposits.

## Consequences

- Dated depreciation rates (for example Income Tax Act blocks) are not shipped as rule data yet; a tenant sets its own per category.
- Tenants that enable `assets` after the fact run `pnpm migrate:module assets`; roles come from core migration `0016`.
