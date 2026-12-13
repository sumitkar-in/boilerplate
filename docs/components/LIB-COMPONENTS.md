# Reusable Library Components (`libs/*`, backend)

Each entry is a small, tested, documented unit with a public API in the package `index.ts`. Layer rules: L0 → L3 imports only downward (PLAN.md §4). Task IDs show where each is built.

## L0 — `libs/common`
| Component | Purpose | Task |
|---|---|---|
| `AppError`, error code registry | typed errors independent of transport | T-012 |
| `Result<T,E>` | explicit success/failure | T-012 |
| `uuidv7()`, branded IDs | time-ordered IDs, type safety | T-012 |
| `ClockPort`, `IdPort` | deterministic tests | T-012 |
| `DomainEvent` envelope | id, type, version, tenantId, occurredAt, payload | T-012 |
| `assertNever`, `invariant()` | exhaustiveness, invariants | T-012 |

## L1
| Lib | Components | Task |
|---|---|---|
| `libs/money` | `Money`, `Rational`, `Rate`, rounding modes + increments, `allocate`, `splitEven`, `prorate`, `convert`, `parse`, `format`, ISO currency table, Zod `moneySchema`, ESLint rules | T-012a |
| `libs/time` | timezone resolution chain, business dates, fiscal calendars (4-4-5, 52/53-week, 13 periods), business-minute calendar, day-count conventions, period labels | T-012b |
| `libs/config` | Zod env schema, driver discriminated unions, `.env.example` generator | T-013 |
| `libs/logging` | Pino factory, request/tenant context mixin, redaction paths | T-014 |
| `libs/security` | Argon2id, HMAC, constant-time compare, token generators, masking (`maskIdentifier`, `maskEmail`, `maskPhone`), check-digit algorithms (Luhn, Verhoeff, mod-N) | T-031, T-236 |

## L2
| Lib | Components | Task |
|---|---|---|
| `libs/database` | pool, `withTransaction`, `TenantDb` types, tenant table factory (LRU), `DdlGenerator`, `raw/` (locks, session, grants, activity, ddl-fallback, explain), exception registry, introspection helpers | T-016, T-051, T-053 |
| `libs/redis` | client, key builder, cache-aside with stampede lock, distributed lock | T-017 |
| `libs/queue` | BullMQ facade, job envelope, base processor (ALS rebuild), retry presets, DLQ, scheduler registry | T-018, T-125 |
| `libs/http` | exception filter, Zod pipe, request-id, cursor pagination (HMAC cursor), idempotency interceptor, problem codes | T-015, T-091 |
| `libs/observability` | OTel setup, metric helpers, per-tenant labels, health indicator primitives | T-023 |
| `libs/events` | transactional outbox, relay, consumer inbox dedupe, event schema registry, versioned upcasters | T-090, T-091 |
| `libs/adapters/*` | ports + drivers (see table below), decorator wrappers (retry, timeout, circuit breaker, metrics, audit), contract harness | T-085 |

### Ports and drivers
| Port | Drivers | Task |
|---|---|---|
| StoragePort | s3 (S3/R2/MinIO), local | T-086 |
| MailPort | smtp, ses, resend, console | T-087 |
| **WhatsAppPort** | cloud-api (pinned Graph API version), fake | T-401 |
| MessagingPort (SMS) | sms providers, noop | T-428 |
| AiAgentPort | none (default), pluggable drivers | T-416 |
| BackupTargetPort | local, s3 | T-067 |
| SecretsPort | env, file, cloud secret managers | T-013 |
| CryptoPort | local-key envelope, KMS | T-236 |
| AcmePort / DnsPort / CertStorePort | letsencrypt, zerossl, fake / node-dns, doh, cloudflare / disk | T-076, T-077 |
| PaymentPort | gateway A, gateway B, manual, none | T-118 |
| **EDocumentPort** | clearance-*, network-* (UBL/Peppol-style), reporting-*, archive-only, fake | T-116 |
| **BankStatementPort** | CSV, ISO-style XML, fixed-width formats | T-178 |
| **SalaryPaymentFilePort** | bank bulk formats, wage-protection formats | T-216 |
| **StatutoryFilingPort** | per filing definition renderers | T-221 |
| **LabelPrinterPort** | pdf-sheet, zpl, fake | T-302 |
| **RfidReaderPort** | vendor SDK drivers, fake | T-302 |
| ReportExportPort | pdf, xlsx, csv, xml | T-176 |
| ScanPort / BreachedPasswordPort / AuditSinkPort / OAuthProviderPort | clamav/noop · k-anon/noop · db/worm/syslog · google | T-086, T-031, T-088 |

## L3
| Lib | Components | Task |
|---|---|---|
| `libs/pack-sdk` | `AppPackManifest`, `FeatureManifest`, `RulePackManifest`, `defineTenantTemplate`, `auditColumns()`, migration step types, conformance checks | T-050, T-059 |
| `libs/rules-runtime` | rule-pack loader, schema validation, date resolution, version pinning, snapshotting (`rule_snapshot`), golden runner | T-113 |
| `libs/tax-engine` | archetype registry (A1–A6 + custom), jurisdiction tree, determination (place of supply, split, reverse charge, nexus, exemptions), calculation (inclusive/exclusive, levels, compounding graph), explanation trail, return box engine, credit utilisation matrix, withholding threshold tracker, **preset loader (GST default, VAT, excise, service tax, customs, sales tax, withholding)**, custom tax builder validator | T-113…T-116, T-113b, T-115a |
| `libs/ledger-core` | account natures, voucher validation (balanced per currency, one-sided lines), signed-balance math, sharded balance math, report-definition engine (statements), ageing, interest (day-count), depreciation methods, valuation methods (FIFO/WA/standard), FX revaluation, consolidation/elimination | T-170…T-194 |
| `libs/finance-math` | amortisation schedules (EMI, equal principal, flat, interest-only/balloon, step, revolving daily balance), deposit maturity (simple, compound, recurring), premature closure, effective interest rate, day-count accruals, schedule versioning | T-196 |
| `libs/payroll-core` | component graph + topological sort, formula DSL (sandboxed, Rational), wage-definition engine, statutory archetypes S1–S14, withholding W1–W4, proration, arrears, loan schedules, settlement calculator, **presets (PF, ESI, PT incl. WBPT and custom slabs, LWF, gratuity, bonus, mediclaim)** | T-210…T-219, T-213a–c |
| `libs/labels` | tag-code generator with check digit, Code128/QR/DataMatrix encoders, label layout renderer, EPC encoder/decoder | T-302 |
| `libs/kit` | **workflow engine** (statuses, transitions, conditions, validators, post-functions), **fractional rank**, **query-language toolkit** (AST → Drizzle with whitelists) — shared by Tasks and Marketing (T-145); cursor pagination, soft-delete, optimistic locking (`version`), `@Audited()`, `@RequiresConsent()`, `@RequireStepUp()`, upload pipe, streaming CSV/XLSX export, numbering series client, approval-request client, state-machine helper (typed transitions + history), LexoRank, TQL-style query parser toolkit (AST → Drizzle where with whitelist), template renderer (logic-less, sanitised), egress-safe HTTP client (allow-list, private-IP block) | various |
| `libs/testing` | Testcontainers, factories, two-tenant fixtures, contract harness, golden runner with money-aware diffs, property generators (`arbMoney`, `arbVoucher`, `arbPayslipInput`) | T-022 |
| `libs/api-client` | generated typed client, money string types | T-131 |

## Shared domain services (features)
| Service | Owner | Used by |
|---|---|---|
| `NumberingSeriesService` | features/numbering (T-112a) | billing, accounting, hrms, assets |
| `ApprovalService` (4-eyes, maker-checker) | features/admin (T-040) | platform admins, payroll, vouchers, transfers |
| `EntitlementService` / `UsageService` | features/entitlements (T-106, T-110) | all packs |
| `AuditService` | features/audit (T-088) | all |
| `FileService` | features/files (T-086) | all |
| `NotificationService` | features/notifications (T-087) | all |
| `ConsentService` / `DsrService` / `RetentionService` | features/compliance | all packs |
