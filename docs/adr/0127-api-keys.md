# 0127. Tenant API keys

- Status: Accepted (user sign-off 2026-12-25, RT-11)
- Date: 2026-12-25

## Context

Other systems must call the API without a person signing in (13.10). Every route today expects a session token.

## Decision

- A key is a random secret starting `bk_`, shown once. Only its SHA-256 hash is stored, in the core schema,
  because the tenant is not known until the key is looked up.
- A key acts as the person who created it: their branch limits apply. Its permissions are the ones chosen for it
  that the person **still** holds. It stops when the person leaves or is deactivated, on expiry, or on revoke.
- A key is refused unless the route belongs to a feature module, declares `@Permissions()` and has no
  `@Roles()`. Sign-in, sessions, members, roles, tenant settings and key management are therefore out of reach.
- Requests per key are limited per minute (`API_KEY_RATE_LIMIT`).
- Only owners and admins create and revoke keys, from a signed-in session.

## Consequences

New core routes are closed to keys without anyone having to remember. A feature route with a permission is open
to a key holding it.
