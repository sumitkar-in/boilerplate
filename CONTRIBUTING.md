# Contributing

Thanks for helping. Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## Set up

Follow [docs/local-setup.md](docs/local-setup.md). In short: copy `.env.example` to `.env`, run `pnpm install`, `pnpm infra:up`, then `pnpm dev`.

## Before you write code

- Read the working rules in [CLAUDE.md](CLAUDE.md) and the layout in [docs/FOLDER-STRUCTURE.md](docs/FOLDER-STRUCTURE.md).
- Use a generator for any new model, module, page, cron job, load test or dashboard: see [skills/code-generation/SKILL.md](skills/code-generation/SKILL.md).
- Changing a module boundary needs an ADR first: see [skills/write-adr/SKILL.md](skills/write-adr/SKILL.md) and [docs/adr](docs/adr).

## Rules that reviews enforce

- Tenant data is read and written only through `withTenantDb()`. Never take a tenant id from a request body.
- Every write endpoint has a validated DTO and stays behind authentication, permissions and the module's feature key.
- Money is integer minor units with a currency code. Posted records are never edited; corrections are new documents.
- Tunable values come from configuration, tenant settings or dated rule data, not literals in code.
- UI text goes through `useTranslation()`.
- Secrets live in `.env` only, never in code, seeds, scripts or logs.

## Branches and commits

- Branch from `main`. Keep one task per pull request.
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/), for example `fix(retail): keep held bills on save`. A hook checks this.

## Before you open a pull request

```sh
pnpm lint && pnpm build && pnpm --filter api test
pnpm --filter api test:e2e   # needs Postgres and Redis
```

Add unit tests for pure calculations and an end-to-end test for new behaviour of the API. Run `pnpm audit` if you changed dependencies. Fill in the pull request template and say what you did not test.

## Reporting bugs and security issues

Open an issue with the template for bugs and ideas. Do not report a security vulnerability in a public issue: contact a maintainer privately.
