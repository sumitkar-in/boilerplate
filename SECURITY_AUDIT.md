# Security audit

**Internal review · 14 December 2026 · Git base `989d2c7`**

## Remediation update

H01–H09 have code changes and local regression coverage. The findings below preserve the original baseline. Production rollout and operational verification remain open. See the [migration, key rotation and rollout guide](docs/security-rollout.md).

| Finding | Implemented change | Local verification |
|---|---|---|
| H01 | Server enrollment restrictions on protected routes, web and mobile enrollment flows | Existing, new and refreshed sessions, policy changes and first enrollment |
| H02 | Expiring pending factors, current factor check, transactional confirmation and in-app notice | Rejected and expired replacements, confirmed replacement, recovery-code rotation |
| H03 | Versioned AES-256-GCM, user-bound ciphertext, startup conversion | Legacy conversion, idempotent second pass, key rotation and tamper checks |
| H04 | Random schema identity, byte limit, immutable registry mapping | Schema bounds, independent schema after slug reuse |
| H05 | Locked transactional deletion, local audit setting, deletion receipt and cache eviction | Forced rollback, committed deletion and immediate reuse |
| H06 | Request-scoped tenant ID and no persistent Python knowledge store | Same-slug separation and mismatched tenant rejection |
| H07 | Authenticated service requests covering route and full tenant payload, freshness and replay checks, separate Compose network | Signed chat, MCP, invalid signatures, stale requests and replay |
| H08 | Explicit model origin allowlist and HTTPS in production | Missing, unapproved and invalid origins rejected |
| H09 | Removed the separate write and deletion mirror. PostgreSQL supplies current snapshots | Source and skill deletion with AI enabled and disabled, empty snapshot handling |

Local checks passed with 702 API unit tests, 410 end-to-end tests across 58 suites, five Python security tests, production API and web builds, mobile type checking and 92 matching packaged assets. Lint reported 393 warnings and zero errors. The E2E run used fresh PostgreSQL 17 and Redis 7.4 fixtures. The model was mocked.

## Original assessment

**Release recommendation** — Resolve the high-priority controls applicable to the deployment before accepting sensitive multi-tenant data. Prioritize mandatory MFA enforcement and tenant lifecycle integrity. Keep the optional AI integration disabled for sensitive workloads until its tenant identity, data destination and deletion controls are verified.

This review records **24 findings, 9 high, 13 medium and 2 low**. The ratings express remediation priority based on potential harm and deployment conditions. They are not CVSS scores. No compromise or production data exposure was established. Keep this report private under [the repository security policy](SECURITY.md).

## Scope and evidence

The review covered selected control paths in NestJS, React, mobile, shared packages, Python AI and MCP, PostgreSQL provisioning, Redis, object storage, Nginx, Docker, dependency management and CI. I reviewed the working tree while unrelated accounting, retail and web changes were in progress. The commit identifies the base. The checks do not certify a frozen release candidate or every line of application code.

| Check | Observed result | Interpretation |
|---|---|---|
| API unit tests | 697 passed in 88 suites | Includes new local tests present during this run |
| Selected auth, guard, tenant, audit, storage and configuration tests | 175 passed in 19 suites | Subset of the unit coverage, counted once |
| Earlier isolated API E2E run | 405 passed in 57 suites on PostgreSQL 17 and Redis 7.4 | Prior review of the same base, before the latest local edits. CI specifies PostgreSQL 16 |
| Repository secret scanner | 1,723 files checked, zero pattern matches | Filtered file set, no history scan |
| pnpm registry audit | 1,576 total dependencies, zero reported advisories at every severity | Registry request succeeded outside the restricted sandbox. A second audit using copied manifests and lockfile without the configured exclusion returned the same counts |
| Python packages and container images | Unverified | Local pip-audit and Trivy executables unavailable. Scheduled workflow definitions were reviewed, with no CI run results available |
| Deployment, devices and operations | Unverified | No live service probing, production access, active attack simulation, browser or native device tests, live model calls, cloud configuration inspection or restore exercise |

The entries below are source-level observations. Runtime consequences are conditional unless explicitly measured. **Verify** describes closure criteria for a controlled test environment. Paths are relative to the repository root. The earlier [code review](CODE_REVIEW.md) covers business logic and reliability in more detail.

## Controls already present

- The API verifies access-token purpose, active users and tenants, and resolves normal membership permissions in `apps/api/src/core/auth/auth-context.middleware.ts:68–129`. The tenant module decorator attaches feature and permission guards in `apps/api/src/core/common/decorators/tenant-module-controller.decorator.ts:28`.
- Refresh tokens use random values, hashes at rest, rotation and family revocation logic in `apps/api/src/core/auth/refresh-tokens.service.ts:21–115`. Impersonation starts with a viewer role and an audit event in `apps/api/src/core/auth/impersonation.service.ts:30–67`.
- Production startup checks the JWT secret length in `apps/api/src/core/config/env.validation.ts:103–111`. API bootstrap enables validation, browser security headers and conditional API documentation in `apps/api/src/main.ts:10–75`.
- Web document rendering uses DOMPurify in `apps/web/src/modules/documents/components/DocumentReader.tsx:16`. The Nginx web location sets a content security policy in `infra/docker/nginx/nginx.conf:131–135`.
- Local file operations check upload-root containment in `apps/api/src/core/storage/storage.service.ts:92–104`. The optional object-store bootstrap defaults to private access in `infra/docker/docker-compose.yml:39–43`.
- API and AI runtime images select non-root users. Logging redacts named sensitive fields in `apps/api/src/core/logging/logging.module.ts:71–77`. The audit interceptor records request field names instead of values in `apps/api/src/core/common/interceptors/audit-log.interceptor.ts:86–91`.

## High priority

### H01 · Required MFA is advisory during enrollment

**Evidence.** `apps/api/src/core/auth/auth.service.ts:144–174` issues a full session before calculating the setup flag. The auth context at `apps/api/src/core/auth/auth-context.middleware.ts:68–146` has no enrollment gate. The shared contract exposes the flag, but the web and mobile tenant providers do not consume it. This concerns users who have yet to enroll. Existing enrolled users have a separate verification flow.

**Action.** Enforce a limited setup session server-side, allow enrollment, recovery and logout, and re-evaluate the requirement on refresh and policy changes. Provide a safe first-owner setup flow.

**Verify.** Test both clients and direct API authorization with mandatory enrollment, an existing session when policy changes, completed enrollment and recovery.

### H02 · MFA replacement changes the active factor before confirmation

**Evidence.** `apps/api/src/core/auth/auth.controller.ts:261–283`, `two-factor.service.ts:30–53` in the same directory and `apps/api/src/core/users/users.service.ts:131–145` write the new seed into the active field when setup begins. The existing factor can stop working even if replacement is abandoned.

**Action.** Require recent identity verification for replacement. Store pending enrollment separately with expiry and atomically promote it after confirmation. Notify the user.

**Verify.** A cancelled or expired replacement preserves the old factor. Successful replacement retires the old factor and updates recovery material consistently.

### H03 · Authenticator seeds lack application-level encryption

**Evidence.** `apps/api/src/core/users/users.service.ts:131–138` writes the generated seed directly to the text field in `apps/api/src/core/database/schema/core-schema.ts:75`. Database-level encryption and backup policies were not inspected.

**Action.** Encrypt seeds with a managed key separate from the database, restrict decryption to verification, support key rotation and migrate existing values. Keep backup codes one-way hashed.

**Verify.** A synthetic enrollment leaves no readable seed in persistent rows or logs. Rotate keys and verify existing accounts still work.

### H04 · Schema identity can diverge from tenant identity

**Evidence.** `apps/api/src/core/tenants/dto/create-tenant.dto.ts:5–10` does not bound the slug length. `apps/api/src/core/database/tenant-migration-runner.ts:35–54` and `scripts/database/lib/migration-runner.js:32–50` derive prefixed names. Registry uniqueness covers text, while [PostgreSQL limits identifiers to 63 bytes by default](https://www.postgresql.org/docs/16/sql-syntax-lexical.html). This creates a potential isolation and deletion risk. No collision was tested against real data.

**Action.** Derive bounded immutable schema identifiers, validate both creation paths and reconcile existing registry mappings read-only before any destructive migration.

**Verify.** Boundary and normalization tests prove one schema per tenant. Reject ambiguous mappings before provisioning, migration or deletion.

### H05 · Tenant deletion can leave inconsistent data and audit state

**Evidence.** `apps/api/src/core/tenants/tenant-provisioning.service.ts:153–184` drops the schema and deletes records in separate statements. The session-scoped audit purge setting is reset only on the success path. The method also omits cache invalidation used in `tenants.service.ts:335–345` in that directory.

**Action.** Mark the tenant unavailable first, revoke sessions, use a database transaction and transaction-local settings, discard unhealthy connections, then invalidate caches. Track external cleanup separately with retries and retain a policy-approved deletion receipt.

**Verify.** Inject failures into an isolated fixture at each phase. Confirm rollback or a recoverable disabled state, clean pooled connections, immediate cache invalidation and consistent audit records.

### H06 · AI data identity follows a reusable tenant slug

**Evidence.** `apps/ai/knowledge_ai/storage.py:12–24` prefers a slug for the persistent directory. The API deletion workflow in H05 has no corresponding AI purge. The Compose AI profile persists data across restarts. This matters when AI has stored data and a slug is reused.

**Action.** Key all AI storage by immutable tenant ID. Reconcile existing data ownership before migration and include replicas, derived data and backups in offboarding policy.

**Verify.** Two synthetic tenants using the same display slug at different times have disjoint stores. Cleanup is idempotent and recorded.

### H07 · AI service trusts caller-supplied tenant context

**Evidence.** `apps/ai/knowledge_ai/main.py:35–104` and `apps/ai/knowledge_ai/mcp.py:50–90` receive tenant identity in request data. The API client in `apps/api/src/modules/knowledge-bot/knowledge-bot.service.ts:431–462` sends no service credential. Compose does not publish the AI port directly, which limits exposure. Network trust alone carries the authorization burden.

**Action.** Isolate the AI service network, authenticate service callers and bind tenant claims to a verified server identity. Apply the same policy to MCP, including read operations.

**Verify.** Integration tests enforce caller identity, intended audience, tenant binding and read/write permissions. Verify the deployed network policy separately.

### H08 · AI model destination defaults to a fixed LAN address

**Evidence.** `infra/docker/docker-compose.yml:139–146` and `apps/ai/knowledge_ai/graph.py:32,43–68,128–137` default to an HTTP model service on a specific private network address. Prompts can contain tenant sources and skills. The API integration defaults off. Actual destination ownership and transport were not verified.

**Action.** Require an explicitly approved model endpoint when enabled, authenticate transport, restrict outbound destinations and document the data processing boundary.

**Verify.** Production startup rejects an absent or unapproved destination. Confirm routing and redaction using synthetic content only.

### H09 · AI deletion can fail after the source is removed locally

**Evidence.** `apps/api/src/modules/knowledge-bot/knowledge-bot.service.ts:76–92,121–133,358–361` removes database rows before remote synchronization. A failed sync leaves no local row for the normal retry. Disabled sync skips the operation. Stale content can remain available after deletion.

**Action.** Persist cleanup tasks in the same transaction as the change, use idempotent consumers and reconcile indexed data with the authoritative store. Restrict retrieval while deletions are pending.

**Verify.** Simulate unavailable and disabled AI services with synthetic records. Confirm eventual removal after recovery without manual database edits.

## Medium priority

| ID | Control and evidence | Action | Verify |
|---|---|---|---|
| M01 | Authentication throttling is inconsistent. `apps/api/src/core/auth/auth.controller.ts:53–96` shows explicit throttling for tenant login only. No equivalent global guard was identified in `apps/api/src/app.module.ts:113–154`. External limits are unknown. | Apply a shared policy for sensitive authentication operations, including privileged login and MFA. Account for proxies and multiple API instances. | Use guard tests with mocked clocks and counters. Review deployed gateway policy. |
| M02 | Web access and refresh tokens persist in browser storage. Impersonation backup uses session storage. `apps/web/src/core/api-client.ts:26–85` clears only the primary keys on normal cleanup. | Prefer an HttpOnly, Secure refresh cookie with suitable SameSite and CSRF protection or a server session. Minimize script-readable token lifetime and clear backups on final logout. | Test expiry, multiple tabs, account changes, explicit return from impersonation and final logout. |
| M03 | Mobile stores session credentials and backup in AsyncStorage. `apps/mobile/src/core/api-client.ts:27–32,46–85` also starts persistence operations without awaiting completion. | Use OS-protected credential storage, migrate and remove legacy values, and await critical cleanup. | Verify on iOS and Android after restart, failed writes and logout. See [React Native security guidance](https://reactnative.dev/docs/security). |
| M04 | The configured idle timer runs in `apps/web/src/core/layout/AppShell.tsx:172–199`. No matching API or mobile enforcement was identified. Token expiry is separately configured in `apps/api/src/core/config/auth.config.ts`. | Make server session expiry authoritative and document idle versus absolute limits. | Test idle expiry across web, mobile and refresh using a controlled clock. |
| M05 | `apps/api/src/core/common/guards/permissions.guard.ts:17–25` allows missing permission metadata. Other guards may still apply. This is a maintenance risk, with no specific unauthorized operation demonstrated. | Require explicit permission or intentionally shared access declarations for tenant operations. | Add a CI metadata coverage test and positive and negative role matrices for new modules. |
| M06 | `scripts/database/create-tenant.js:25–51` duplicates a narrower permissions matrix than `packages/contracts/src/rbac.ts:22–61`. CLI-created roles can lose expected capabilities. | Seed from one versioned source. Review existing custom roles before reconciliation. | Compare effective permissions for every system role after CLI and HTTP provisioning. |
| M07 | `apps/api/src/core/tenants/dto/update-tenant-settings.dto.ts:78–84` checks the outer settings object only. `tenants.service.ts:254–290` merges a cached snapshot, allowing concurrent edits to replace policy changes. | Validate nested sections with typed DTOs, constrain ranges and use versioned writes. | Reject invalid policy types and verify independent simultaneous edits survive. |
| M08 | `apps/api/src/core/common/interceptors/audit-log.interceptor.ts:96–116` writes asynchronously with a console fallback. A completed operation can lack a durable audit event. | Persist critical events transactionally or use a durable outbox. Alert on failures and define retention. | Test failed storage, restart and replay. Verify attribution and absence of secrets. |
| M09 | `apps/api/src/core/redis/redis.module.ts:14–24` reconstructs queue connection options without retaining TLS settings, while `redis.providers.ts:10` consumes the URL directly. | Centralize validated connection options, certificate validation and database selection. | Test cache and worker against the same TLS-only fixture, including invalid certificates. |
| M10 | `infra/docker/nginx/nginx.conf:78–129` routes administrative and diagnostic tools through the application ingress. Compose publishes HTTP and HTTPS. Runtime availability and external access rules are unknown. | Use a separate restricted administrative ingress and disable unused diagnostics. Require strong administrator identity controls. | Review rendered production routes and network policy against the intended service inventory. |
| M11 | `infra/docker/docker-compose.yml:15–43,83–87,121–125` has predictable local object-store credential fallbacks and an optional public-read toggle. The profile is optional and private by default. | Require unique managed credentials outside development. Separate bootstrap and application identities. Prevent public access to tenant uploads. | Validate production configuration and private bucket policies with synthetic fixtures. |
| M12 | `.dockerignore`, `apps/api/Dockerfile:28–31` and `infra/docker/nginx/Dockerfile:18,23–32` allow local certificate and upload directories into broad build contexts. The Nginx image also generates a fallback key. Compose normally mounts host certificates. | Exclude certificates, uploads and local data from builds. Supply production TLS keys only at runtime. | Check build-context manifests and image inventories for unintended material without printing key contents. |
| M13 | `apps/ai/pyproject.toml:6–15` uses minimum versions and `apps/ai/Dockerfile:5–6` installs without a committed Python lock. `.github/workflows/codeql.yml:44–49` selects JavaScript and TypeScript only. | Lock Python dependencies, generate a resolved inventory, scan Python in CI and gate release images on reviewed findings. | Rebuild twice and compare inventories. Archive Python analysis and image scan results for the exact release. |

## Low priority

| ID | Evidence | Action and verification |
|---|---|---|
| L01 | `pnpm-workspace.yaml:22–24` excludes [a Quill advisory](https://github.com/advisories/GHSA-v3m3-f69x-jf25). No Quill entry was found in the current lockfile. The unfiltered audit also returned zero. | Remove the stale exclusion. Require an owner, rationale and review date for future exceptions. Verify the registry audit remains clean. |
| L02 | `scripts/security/check-secrets.js:15–31` excludes tests, Markdown, selected seed scripts and other paths. The clean scan is limited to selected tracked files. | Supplement with a redacted repository-wide and history scan, narrow exclusions and use synthetic fixtures to verify detection. Keep sensitive reports private. |

## Operational follow-up

1. **Identity and platform owners** should close H01–H05 first. Record the authorization matrix, factor lifecycle tests and isolated tenant rollback results.
2. **AI and data owners** should close H06–H09 before enabling sensitive AI processing. Confirm whether chat history is intentionally tenant-wide. The queries in `apps/api/src/modules/knowledge-bot/knowledge-bot.service.ts:151–157,316–331` do not separate conversations by participant. Document audience and retention before adding history to prompts.
3. **Infrastructure owners** should verify administrative ingress, TLS, secret rotation, storage access, backup restoration and tenant deletion on the deployed configuration. Confirm whether retention days in `apps/web/src/core/pages/settings/DataSection.tsx:22–29` have an external enforcement process. No repository job consuming that setting was identified.
4. **Release owners** should rerun the full E2E suite on a frozen revision and provision a tenant through the packaged API. Confirm all 18 feature manifests, 74 module SQL files and baseline migrations are present. The prior review found an environment-dependent asset copy failure and a separate Docker baseline path discrepancy.
5. **Application owners** should add concurrency tests for payroll approval, recovery and loan posting, using the integrity findings in [CODE_REVIEW.md](CODE_REVIEW.md). Include user attribution and a reconciliation check for each committed journal.
6. **CI owners** should review actual scan artifacts. The weekly Trivy steps in `.github/workflows/weekly-security.yml:84–198` use reporting mode. The presence of a workflow does not establish a passing release gate. Track remediation owner, due date, evidence and retest status for each applicable finding.

## Reference guidance

- [OWASP multifactor authentication guidance](https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html) informs H01–H03, especially identity verification during factor changes.
- [OWASP multi-tenant security guidance](https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html) informs tenant identity, isolation and offboarding in H04–H09.
- [OWASP session management guidance](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) informs M02–M04 and server-enforced expiry.
- [OWASP logging guidance](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html) informs M08 and the recommendation to keep tokens and credentials out of evidence.
