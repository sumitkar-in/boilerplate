# ADR 0107 — NT-01: Email adapters and per-tenant SMTP

- Status: proposed
- Alignment with boilerplate: Adopted
- Date: 2026-12-14
- Deciders: Sumit

## Context

The `notifications` module queued email, but the worker only ever captured it in memory. Tenants need to send from their own mail server, so their messages carry their own sender and reputation, and payslip and invoice email can follow.

## Decision

- A port, `EmailAdapter` (`send(message) -> { messageId, via }`), with two adapters: `SmtpEmailAdapter` (one tenant's own server) and `PlatformEmailAdapter` (the platform's `MAIL_*` settings, or in-memory capture when `MAIL_HOST` is empty). `EmailAdapterFactory.forTenant()` returns the tenant's adapter when it has switched one on, the platform's otherwise. Callers and the worker depend on the port only.
- One settings row per tenant (`nt_smtp_configs`, a unique `singleton` column). `GET/PUT/DELETE /notifications/smtp` and `POST /notifications/smtp/test` need `tenant:settings:read` / `tenant:settings:update`.
- The SMTP password is sealed with AES-256-GCM (`SecretCipher`) under `SMTP_SECRET_KEYS`, a separate key list from `MFA_KEYS`, `AI_SIGNING_KEY` and `JWT_SECRET` (startup refuses a shared key). The tenant id is authenticated with the data, so a value copied to another tenant will not open. The first key writes and all keys read, which is how a key is rotated. The password is write-only: it is never returned, and omitting it on save keeps the saved one.
- A tenant-chosen host is an SSRF risk. Ports are limited to 25, 465, 587 and 2525. The host is resolved at send time; every address must be public (no loopback, private, link-local, carrier-grade NAT, multicast or reserved ranges, IPv4 or IPv6), and the worker connects to the checked address while verifying the certificate against the real name. TLS is required unless `SMTP_ALLOW_PLAIN=true`; private hosts are allowed only with `SMTP_ALLOW_PRIVATE_HOSTS=true` (development).
- A failed test send is reported in the response body, not as a server error.

## Consequences

- Delivery now depends on the tenant's server. A bad setting fails the notification log entry with the SMTP error; it does not fall back silently to the platform mail, so a message never leaves from a sender the tenant did not choose.
- The platform needs `SMTP_SECRET_KEYS` before any tenant can save a password. A multi-replica rotation distributes both keys first, then reorders.
- Not covered: bounce handling, per-tenant rate limits, DKIM and SPF checks, OAuth mail providers (Google, Microsoft). Each is an additional adapter or a later change.
