# ADR 0144: Equal GST halves are rounded on their own

Status: proposed

## Context

Rule M8 rounds a line's tax once and shares it between its parts. At 18% on 100.50 that gave central tax 9.05 and
state tax 9.04. Central and state GST are two taxes under two laws at the same rate, so they must be equal: the
invoice portal refuses a document where they differ, and the returns show a mismatch.

## Options considered

1. Keep one rounding and give the spare unit to one part. The present behaviour. Rejected.
2. Round the total to an even number. The amount then depends on neither rate. Rejected.
3. Work out each equal part from its own rate and add them. Chosen.

## Decision

- When a supply inside one place carries two parts of the same rate, each part is `round(base x rate)` and the line
  tax is their sum. Every other split still follows M7 and M8.
- With tax-inclusive prices each part is `round(price x rate / (1 + total rate))` and the taxable value is what is
  left, so the price never changes.
- A credit note takes its tax from the original lines, so documents posted before this keep their own amounts.

## Consequences

A line inside the state can differ by one minor unit from the same line sent to another state.
