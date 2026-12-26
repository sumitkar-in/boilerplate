# ADR 0138: Directory provisioning over SCIM

- Status: accepted (public route approved by the owner for 12.3)
- Date: 2026-12-26

## Context

A company's identity provider should add and remove people. Accounts are platform-wide while
membership is per company, so one company's directory must not be able to change another's person.

## Decision

- `core/scim` serves SCIM 2.0 under `/api/v1/scim/v2`. It is loaded by the API only.
- One token per company, made by an owner, stored as a hash. The company comes from the token alone.
- A new person is invited as a member; nobody gets access without accepting.
- Switching a person off removes this company's membership, invites and sessions. The account's
  email, password and active flag are never written.
- The directory removes whoever it switches off, administrators included. A company keeps at least
  one owner however a member is removed.
- The directory sees only the groups it made, and those are not edited by hand while it is connected.
- Request bodies differ between providers, so they are read by tested pure functions, not DTOs.

## Consequences

Provisioned people need an invite link until single sign-on exists. Disconnecting releases the groups; after
reconnecting, a group of the same name must be renamed or deleted before the directory can make it.
