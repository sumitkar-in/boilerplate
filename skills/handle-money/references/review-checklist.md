# Money PR checklist

- [ ] No `number` for amounts; no `parseFloat`, `toFixed`, `Math.round`, `Number()` on money (enforce in code review and ESLint).
- [ ] Each `round()` names mode and its source (rule set / config key).
- [ ] Rounded once per declared level; no rounding of partial sums.
- [ ] Every split uses `allocate()` or derived remainder; property test added.
- [ ] Currency checked on every binary op; FX names rate type, date, source.
- [ ] DB: `BIGINT` + currency + CHECK bounds; header = Σ lines verified.
- [ ] API: amounts as strings; client regenerated.
- [ ] UI: `MoneyInput`/`MoneyDisplay`; locale formatting; no float conversion.
- [ ] Idempotency key on money-moving writes; immutable after issue/post/lock.
- [ ] Golden fixtures incl. boundaries, negatives, zero, 0/3-decimal currencies.
- [ ] Second reviewer from the money/finance code owners approved.
