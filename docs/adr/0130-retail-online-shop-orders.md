# ADR 0130: Orders from Shopify and WooCommerce

Status: accepted (signed inbound webhooks approved as RT-11)

## Context

Shops want sales made online to reach stock and books. A delivery from a shop has no user, so no branch rights,
cash register or approval limit to act under.

## Options considered

1. A worker bills each order as it arrives. Needs a system user with posting rights and posts money on the word
   of an unattended delivery. Rejected.
2. Orders are kept as they arrive; a person raises each bill through the counter's own billing path. Chosen.

## Decision

- One direction: orders come in. No stock, price or product is pushed to the shop.
- `POST /retail/store-hooks/:tenant/:connection` is public. It is accepted only with the shop's HMAC-SHA256
  signature over the bytes received, for an active connection of an active tenant with Retail switched on.
  The WooCommerce setup ping is unsigned and only answered. The secret is sealed and never returned.
- One row per shop order. An older delivery never replaces newer figures. Until billed the newest delivery says
  whether it is paid, cancelled or refunded; once billed the figures stay, and a cancellation or refund asks for
  a return until the goods are back. A billed shop order cannot be replaced by a corrected bill.
- A bill is dated the day it is raised. A credit note takes the place of supply of the document it corrects.
- A restricted user sees only the shops of their branches.
- Items are matched by SKU. Place of supply comes from the delivery country and state, the only address parts
  kept. No customer is created: the sale is a walk-in sale.
- The bill must equal the order's total exactly, or the order is held with the reason. Cash on delivery is not
  paid until the order is completed. The money goes to a non-cash payment mode chosen for the shop.
- Bill and link are written in one transaction with the order row locked.

## Left out

Automatic billing, orders delivered abroad or without a state, lot and serial tracked items, partial returns from
the shop, order fees. Not tried against a real Shopify or WooCommerce shop: field names come from their published
documents and source, and the WooCommerce version 3 order controller was not read.
