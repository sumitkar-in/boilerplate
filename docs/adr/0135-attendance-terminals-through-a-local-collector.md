# ADR 0135 — Attendance terminals reach the API through a collector on the company's network

## Status

Proposed. The biometric conditions of ADR 0118 (also proposed) apply.

## Context

Fingerprint, face and card terminals of the common ZKTeco and eSSL kind push their attendance log over plain HTTP and
cannot send our authentication headers.

## Options considered

1. A public endpoint the terminals call directly, trusted by serial number.
2. A small program on the company's network that accepts the pushes and forwards them with an API key.
3. File upload only.

## Decision

Option 2, with option 3 for sites that cannot run it.

- `scripts/attendance/device-collector.js` accepts listed serial numbers and forwards only the attendance log. User
  lists and templates a terminal sends are answered and discarded.
- It answers "OK" only after the API has accepted the lines. A terminal is expected to resend anything else; that is
  not confirmed on hardware, and exporting the log and uploading it is the fallback.
- The API parses the log itself, so a push and an uploaded file give a read the same id and it counts once.
- The collector's key holds `attendance:devices:create` and can do nothing else.
- Option 1 would be a new public route and is not built.

## Consequences

The company has to run one program on site. A serial number is not a secret, so the collector's port must only be
reachable from the terminals. Built from the protocol as open-source libraries describe it and tested with a simulated
terminal, not with hardware.
