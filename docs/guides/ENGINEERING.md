# Engineering (NestJS)

1. **Inspect before changing**: read the task, ADRs, package README and installed versions; follow repository conventions over memory.
2. **One owner per capability**: code lives in exactly one lib/feature/pack; apps only compose.
3. **Folder anatomy** per feature/pack: `api/` (controllers, DTOs) → `application/` (use cases) → `domain/` (pure rules) → `infra/` (repositories, adapters) → `jobs/`.
4. **Controllers are thin**: validate (Zod), authorise (guards), call one use case, map result. No business rules.
5. **Domain is pure**: no Nest decorators, no I/O, no `Date.now()` (use `ClockPort`). Calculations live here and are property-tested.
6. **Errors**: throw `AppError(code)`; the HTTP filter maps codes to status. Never leak stack traces or internal IDs.
7. **Validation once at the edge** with shared Zod schemas; internal calls trust typed inputs.
8. **DI tokens for ports**; inject interfaces, not drivers. No `new VendorClient()` outside drivers.
9. **Request scope only via ALS** (`nestjs-cls`); never request-scoped providers for tenant context.
10. **Async work through queues** with envelopes carrying tenantId; jobs re-check entitlements and maintenance.
11. **Events via outbox only**; consumers idempotent; payloads are IDs, not PII.
12. **Configuration via Zod-validated env**; no `process.env` outside `libs/config`.
13. **Avoid premature patterns**: start with cohesive modules; introduce CQRS/read models/services only for measured pressure (record an ADR).
14. **Public API discipline**: export only what other packages need from `index.ts`; mark internal with `@internal` and lint deep imports.
15. **Keep PRs small** (≤ ~400 lines of non-generated diff); one task per PR series.
