# ADR 0118 — HR-06: Biometric and location capture need consent and are off by default

- Status: proposed
- Alignment with boilerplate: Adopted
- Date: 2026-12-24
- Deciders: Sumit

## Context

The feature list asks for face, fingerprint, GPS and geofence attendance. This is sensitive personal data.

## Options considered

1. Not supported. 2. Store raw biometrics. 3. Accept results from devices, store no templates, require consent.

## Decision

Option 3.
- Devices and the phone do the matching. The server stores punch time, source and a verification result, never a biometric template.
- Location is captured only at the punch, only with recorded consent, and purged after a configured retention period.
- A non-biometric way to punch always exists.
- Off per tenant until enabled. Legal review is needed before enabling.

## Consequences for the affected modules

`attendance` gains consent records and a retention job. Device integrations use one punch-intake contract.

## Links

[HRMS checklist](../modules/hrms-checklist.md)
