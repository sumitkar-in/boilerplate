# ADR 0131: Customers sent to HubSpot

Status: accepted

## Context

Checklist 13.11 asks for a third-party CRM. Customers are accounting parties, kept and shown by Retail.

## Decision

- One provider, HubSpot, one way: active customers with an email become contacts, by HubSpot's batch upsert
  matched on email. Nothing is read back and nothing is deleted there. No id is stored: the email is the match.
- The worker sends what changed since the last run that went through, hourly by default and on request. Any
  refusal (including a partial one) is recorded and the whole set is sent again next time.
- The token is sealed, never returned, and HubSpot's replies are not logged or stored beyond their status.
- It lives in Retail, not the CRM module, because the customers are Retail's.

## Left out

Other CRMs, customers without an email, addresses, reading from HubSpot. Not tried against a real account: built
from HubSpot's published documentation. HubSpot warns that upsert on email does not do partial updates.
