# ADR 0122: Payment providers by polling, per tenant; cash register sessions

Status: accepted for retail. ADR 0111 (provider webhooks) stays proposed.

## Context

Shops take UPI, card and bank money, and want to send a customer a link for a credit bill. A webhook route would be a
new unauthenticated endpoint, which needs explicit sign-off that has not been given.

## Decision

- UPI without a provider: a QR and `upi://pay` link built from the shop's UPI ID. The system cannot know whether money
  arrived; the cashier checks and records the bank reference.
- Providers sit behind `core/adapters/payment` (Razorpay, PayU, and a fake that exists only outside production).
  Provider addresses come from server configuration; keys are per tenant, sealed with `PAYMENT_SECRET_KEYS`, and are
  passed on every call. No key is returned by the API.
- No webhook. Payment status is asked for, by the user or by the worker (`PAYMENT_LINK_CRON`).
- A link is for what a posted credit bill still owes. One open link per bill. Money seen paid is booked as a customer
  advance with an idempotency key derived from the link, then matched to the bill; what cannot be matched stays as an
  advance. A wrong amount is flagged and not booked.
- A link whose creation was not confirmed is kept as "unknown" and is never retried automatically.
- Money paid on a test account is not booked.
- Cash register: one open session per cashier and per till. Cash bills, refunds, advances and cash in or out are
  stamped with the session inside their own transaction (share lock; closing takes the update lock). Cash in and out
  is booked to one configured ledger, so a cashier never chooses a ledger. Closing posts any difference to the short
  and over ledger, after which the session cannot change. Payment modes are one company's (the tenant profile).

## Consequences

- A payment is noticed at the next check, not at once.
- Provider-side refunds, settlements and fees are not read; they are entered in Accounting.
- Neither driver has been tried against a real account. PayU does not document how a paid link reports itself, so the
  driver waits for a readable collected amount and otherwise stays pending.
