# ADR 0117 — HR-05: Employee PII is encrypted; documents have their own store

- Status: proposed
- Alignment with boilerplate: Adopted
- Date: 2026-12-24
- Deciders: Sumit

## Context

`hr_identifiers` values are masked on read, and no encryption was found. The `documents` module is a wiki, not an employee file store.

## Options considered

1. Masking only. 2. Encrypt identifier values with `core/common/crypto/SecretCipher`. For files: reuse the wiki, or a table in `people` over `core/storage`.

## Decision

Encrypt, and keep files in `people`.
- Identifier and bank values are sealed with `SecretCipher`, context = tenant id, with keys used for no other purpose, supplied through config.
- Existing values are sealed by a resumable backfill job. Duplicate and rehire lookup uses a keyed hash, not the value.
- `hr_employee_documents` holds metadata; bytes go to `core/storage`. Download needs its own permission and is audited.

## Consequences for the affected modules

People migration, backfill and a new environment variable. Losing the key loses the values, so key backup is an operations duty.

## Links

[HRMS checklist](../modules/hrms-checklist.md)
