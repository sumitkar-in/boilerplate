# Security

1. Guard chain order is fixed; every tenant route uses the composite guard (CI scan).
2. Cross-tenant access returns 404; isolation tests auto-generated for every table.
3. JWT ≤ 15 min, refresh rotation with reuse detection, `kid` rotation; token tenant must equal host tenant.
4. MFA for owners/admins/platform admins; step-up for sensitive operations; impersonation cannot approve/post/lock/bill.
5. Secrets only via SecretsPort; never in logs, code or images; secret scanning in CI.
6. Sensitive identifiers stored as tokens/encrypted with blind index; masked by default; reveal is audited and needs permission + step-up.
7. Outbound HTTP via egress-safe client (allow-list, block private/metadata IPs) for webhooks, automation, e-document and bank adapters.
8. User-defined expressions (formula DSL, TQL, custom tax builder, report definitions) parsed to AST with whitelists and depth/size/time limits; never `eval`.
9. Templates logic-less and sanitised; uploads validated by magic bytes, scanned, re-encoded for images.
10. Audit chain append-only with daily anchors; every audit read is itself audited.
11. Least-privilege DB roles; runtime role has no DDL and cannot modify audit tables.
12. Dependency, container and SAST scanning with patch SLAs; SBOM and provenance on releases.
