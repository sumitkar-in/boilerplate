# ADR 0127: Voucher drafts and approval

Status: proposed

## Context

Posted vouchers are append-only (ADR 0019, 0032). The functional spec needs vouchers that can be saved, edited, approved, rejected and cancelled before they reach the books.

## Decision

- `ac_voucher_drafts` holds unposted manual vouchers (journal, payment, receipt, contra). Drafts change no balance and take no voucher number.
- A draft is posted through `PostingService` with the key `voucher-draft:<id>`, so it posts at most once. The voucher's source is the draft.
- Only the creator edits or submits a draft. A posted or cancelled draft cannot change (database trigger).
- Approval is per kind, off by default, and runs on `core/approvals`. The creator never decides. Holders of `accounting:vouchers:approve` may decide without being assigned by a chain.
- The worker posts an approved draft. If the books refuse it (locked period, closed branch), the draft becomes `failed` with the reason and can be edited and submitted again.
- While approval is on for a kind, `POST accounting/vouchers` refuses that kind and every kind that cannot be drafted, and a paid-now expense is refused when payments need approval.
- Adding a kind to approval applies at once. Removing one needs a second person, as in ADR 0093.

## Exempt on purpose

Reversals (already a separate permission), party and bank opening balances, year-end closing, and postings made by other modules.

## Consequences

- A business with one administrator cannot approve its own drafts, and cannot switch approval off again without a second approver.
- Posting follows approval shortly afterwards, not in the same request.
