# 0140. Reversing a depreciation run

Status: proposed, 2026-12-26

## Context

Depreciation runs only go forward, and runs and lines are append-only. A wrong run had no correction.

## Decision

- Only the latest run that is not reversed can be reversed, and not once any of its assets was disposed of.
- The reversal is a new row in `assets_run_reversals`; the run and its lines stay as they were.
- Each of the run's journals is reversed through the posting service (its `reverseWithin`), dated the run's period end, so period locks apply. Journals, asset balances and the reversal row commit together.
- The period can then be run again, so the unique constraints on period end are dropped; the run lock and the check of the last live run keep periods apart.

## Consequences

- It uses the posting service's existing `reverseWithin`.
- A preview runs the same code and rolls back, so it cannot differ from the run.
