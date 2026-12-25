# 0121. Loyalty points are a discount; special prices are set by the counter

Status: Accepted
Date: 2026-12-25

## Context

The retail counter needs loyalty points and prices that differ by customer or customer group. Points could be money the shop owes (a liability posted to the books) or a promise of a future discount.

## Decision

- Points are redeemed as a discount on the bill, through the existing bill discount. Nothing is posted for points earned or outstanding.
- Points live in an add-only ledger in the retail module. A return takes back its share of the points earned and gives back its share of the points spent.
- Earning and spending happen in the bill's own transaction; spending holds the customer's row lock.
- Customer groups and delivery addresses belong to Accounting, beside the party. Special prices belong to retail.
- A special price is applied by the counter screen to lines whose price nobody typed. The server does not force it, because the counter may always override a price.

## Consequences

- Outstanding points are not shown as a liability in the books. If an adviser requires that, a new decision is needed.
- Recurring invoices, quotations and other callers of the bill service do not apply special prices.
- Rates are tenant settings, not dated rule data: they are the shop's own terms.
