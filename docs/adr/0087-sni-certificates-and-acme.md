# ADR 0087 — SNI-selected certificates and app-driven ACME (spike T-003)

- Status: accepted
- Date: 2026-12-10
- Deciders: platform architecture owners

## Context

AD-23 chooses Nginx with SNI-selected certificate paths and application-driven ACME HTTP-01. Spike T-003 (`spikes/proxy-acme/`) proved it against Nginx 1.27 and Pebble (a test ACME CA) using `acme-client` 5.4.0.

## Options considered

1. Variable `ssl_certificate` path derived from the SNI, files written by the app.
2. One Nginx server block per domain, reload on change (rejected: reloads on every domain change).
3. A TLS-terminating proxy with built-in ACME (rejected: moves domain verification out of the app).

## Decision

Option 1. Findings that shape the implementation:

- Captures from `server_name` regexes are **not** available during the TLS handshake. The certificate directory comes from a `map` over `$ssl_server_name` that accepts only lower-case dotted host names; anything else maps to a non-existent directory, so path traversal is impossible.
- A default server with `ssl_reject_handshake on` rejects missing SNI. The tenant server must use a catch-all `server_name ~^.+$`; otherwise the default server rejects every name. A name without certificate files fails the handshake (`internal error`); it is not served.
- Certificates live in `archive/{domain}/{version}/`; `live/{domain}` is a symlink swapped by atomic rename, so cert and key are always read as a consistent pair. Renewals reuse the private key.
- With `acme-client`, `skipChallengeVerification` is required when the CA does the validation; local pre-checks resolve the real DNS name.
- Validation on a macOS bind mount showed handshake failures right after writes (host/VM file cache incoherence). On a Linux filesystem (named volume) 1000+ handshakes during repeated renewals gave zero failures in two runs. Production deployments must keep the cert directory on a local Linux filesystem or a coherent volume, not a macOS/Windows bind mount.

## Consequences

- Positive: new or renewed domains take effect without reloading Nginx.
- Negative: Nginx reads the files on every handshake (no certificate cache with variable paths); session cache and TLS 1.3 resumption keep the cost low.
- Follow-ups: T-075 onward implement domain verification and `CertStorePort`; renewal at 30 days before expiry. Mode A is exercised by the compose stack; Mode B differs only in where the Node process runs.

## Links

- Task T-003; `spikes/proxy-acme/test/proxy.test.ts`; AD-23
