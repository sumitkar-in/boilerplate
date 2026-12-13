# Engineering (NestJS)

Legend: **[now]** already true in the boilerplate · **[adopt]** introduce with the first module that needs it (CRM / Accounting / HRMS / Payroll) · **[later]** hardening backlog.

1. **Generator first** [now]: scaffold with `pnpm generate:*` (`skills/code-generation`); show the spec, get a yes, run the script, do not read generated files back.
2. **One owner per capability** [now]: business code lives in exactly one `apps/api/src/modules/<key>/`; cross-cutting code in `apps/api/src/core/`; shared types/keys in `@boilerplate/contracts`.
3. **Dependency direction** [now]: `modules -> core`; modules never import another module's internals, only its exported service [adopt: ESLint `no-restricted-imports` to enforce] or consume its events.
4. **Module anatomy** [now]: `module.ts`, `controller.ts`, `service.ts`, `dto/`, `entities/`, `migrations/`, `jobs/`, `cron/`, `feature.json`. Business modules add [adopt] `domain/` (pure), `rules/` (dated data), `events/`, `<key>.meta.ts`, `index.ts` (public API).
5. **Controllers are thin** [now]: `@TenantModuleController('<key>')`, `@Permissions(...)`, DTO in, one service call out. No business rules.
6. **Domain is pure** [adopt]: calculations (posting, tax, payroll, schedules, leave accrual) in `domain/` with no Nest imports, no I/O and no `Date.now()`; pass a clock/date in.
7. **Validation once at the edge** [now]: class-validator DTOs with the global `ValidationPipe({ whitelist: true })`; internal calls trust typed inputs. Shared enums/keys come from contracts.
8. **Errors** [now]: Nest exceptions; `assertFound(row, 'Entity')` for not-found; never catch Postgres 23505 (the global `PostgresExceptionFilter` maps it to 409); never leak stack traces or internal ids.
9. **Tenant context** [now]: resolved once per request by the tenant resolver into `TenantContext` (AsyncLocalStorage); service signatures are `(tenant, ...)`; never read a tenant id from the body.
10. **Async work** [now]: BullMQ in the worker (`worker.module.ts`); bulk CSV import/export never in the API process; payloads carry ids + tenant slug; processors rebuild context and re-check the feature flag.
11. **Cross-module integration** [adopt]: exported service for synchronous needs; transactional outbox -> BullMQ event for async (payroll -> accounting journal, CRM won deal -> invoice). Payloads are ids, not PII.
12. **Configuration** [now]: only through `apps/api/src/core/config`; no `process.env` elsewhere; `.env.example` is updated with every new variable.
13. **Avoid premature patterns**: start with cohesive modules; add CQRS/read models/new services only for measured pressure and record an ADR (`skills/write-adr`).
14. **Public API discipline** [adopt]: export only what other modules need from `index.ts`.
15. **Small PRs** [now]: <= ~400 lines of non-generated diff; Conventional Commits (`commitlint` + husky are installed).
