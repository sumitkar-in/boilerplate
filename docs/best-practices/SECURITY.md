# Security

Legend: **[now]** already true in the boilerplate · **[adopt]** introduce with the first module that needs it (CRM / Accounting / HRMS / Payroll) · **[later]** hardening backlog.

1. **Tenant isolation** [now]: all tenant data through `withTenantDb()` inside the owning service; cross-tenant access returns 404; each new table gets an isolation spec (`skills/write-isolation-test`).
2. **Guard chain** [now]: authentication guard -> tenant resolver -> `FeatureFlagGuard` (module key) -> RBAC (`@Permissions`). Routes stay behind it; new public routes need explicit sign-off.
3. **Input validation** [now]: DTO on every write endpoint; whitelist strips unknown keys; `ThrottlerModule` and per-route `rateLimit` stay on.
4. **Auth** [now: JWT + refresh] [later: refresh rotation with reuse detection, Argon2id, MFA/step-up for owners, payroll approval and period lock].
5. **Secrets** only via `.env`/config; never in code, seeds, k6 scripts, dashboards or logs; secret scanning in CI [adopt].
6. **PII** [adopt]: declare per column in `<key>.meta.ts` (`add-pii-field`); never log PII or tokens; statutory identifiers (PAN, Aadhaar, UAN, bank accounts) encrypted at rest or tokenised, masked by default; reveal is audited and permissioned. Sensitive compliance work follows `skills/soc2-compliance-audit`.
7. **Audit** [now: `audit-log.service`] [adopt]: audit event for every money, payroll, permission and period-lock change; metadata holds ids/hashes, not raw PII or amounts; append-only.
8. **Outbound HTTP** [adopt]: adapters use an egress-safe client (allow-list, block private/metadata IPs) for webhooks, e-invoice, bank, WhatsApp.
9. **User-defined expressions** (payroll formula DSL, custom tax builder, report definitions) [adopt]: parse to an AST with a whitelist and depth/size/time limits; never `eval`.
10. **Uploads** [adopt] no magic-byte/content-type validation exists in `documents`/`core/storage` today; add type-by-magic-bytes and size limits before storing payslips, vouchers attachments or HR documents; store outside the web root.
11. **SQL** [now]: Drizzle builders only; no string-interpolated SQL; schema names never from input.
12. **Dependencies** [now]: `skills/security`; run `pnpm audit` when touching dependencies; CodeQL and weekly security workflows exist in `.github/workflows`.
