# Settings and config registry (R-14)

Every tunable, where it lives and its default. A value that is not here is a constant of the domain (feature keys, permission keys, event names, schema names) or it is a bug.

## Environment config (`apps/api/src/core/config/env.validation.ts`)

Validated at start-up; the default is declared once, in that file.

| Name | Default | Meaning |
|---|---|---|
| `NODE_ENV` | `development` |  |
| `PORT` | `3000` |  |
| `REDIS_URL` | `redis://localhost:6379` |  |
| `ACCOUNTING_VERIFY_CRON` | `0 2 * * *` | When the accounting books verifier runs (cron, server time). |
| `INVENTORY_VERIFY_CRON` | `0 3 * * *` | When the inventory stock verifier runs (cron, server time). |
| `EVENTS_MAX_ATTEMPTS` | `8` | Event relay: attempts before an event is dead-lettered. |
| `EVENTS_LEASE_MS` | `120_000` | Event relay: how long a claimed event stays leased to one worker (ms). |
| `EVENTS_RELAY_SWEEP_MS` | `30_000` | Event relay: how often the worker sweeps tenants for due events (ms). |
| `EVENTS_BACKOFF_BASE_MS` | `5000` | Event relay: first retry delay (ms); each retry doubles it up to the cap. |
| `EVENTS_BACKOFF_CAP_MS` | `1_800_000` | Event relay: longest retry delay (ms). |
| `REASON_MIN_LENGTH` | `3` | Shortest reason accepted where a reason is required (reopening a period, and the like). |
| `CRM_PARTY_CODE_PREFIX` | `CRM-` | Prefix of the code given to a party created from a converted CRM lead. |
| `LOANS_ACCRUAL_CRON` | `0 4 1 * *` | When loan and deposit interest is accrued and posted (cron, server time). |
| `ACCESS_TOKEN_TTL_SECONDS` | `900` |  |
| `REFRESH_TOKEN_TTL_DAYS` | `30` |  |
| `API_DOCS_ENABLED` | `false` |  |
| `NESTLENS_ENABLED` | `true` |  |
| `APP_NAME` | `Boilerplate` |  |
| `STORAGE_DRIVER` | `local` |  |
| `STORAGE_LOCAL_PATH` | `uploads` |  |
| `S3_BUCKET` | `app-uploads` |  |
| `S3_REGION` | `us-east-1` |  |
| `OLLAMA_MODEL` | `qwen3:0.6b` |  |
| `LOG_LEVEL` | `info` |  |

## Tenant settings (tables, defaults in the migration)

| Table | Setting | Default |
|---|---|---|
| `assets_settings` | `rounding_mode` | `HALF_UP` |
| `ln_settings` | `rounding_mode`, `default_penalty_bp` | `HALF_UP`, 0 |
| `hr_settings` | `code_prefix`, `code_padding` | `EMP-`, 4 |
| `acSettings` (accounting) | base currency, lock approval, locked-through | set by the tenant |

## Dated rule data

| Table | Holds | Note |
|---|---|---|
| `hr_rules` | identifier formats, insurance wage ceiling | planning defaults, `verified: false` |
| accounting `rules/presets` | statutory tax rates, charts | immutable presets |
| loans day-count and penalty | per product and settings | see ADR 0104 |

## Lint

`no-magic-numbers` (warn) on `modules/**/domain/**` and `*.service.ts` finds inline numbers; it becomes an error once the warnings are cleared.
