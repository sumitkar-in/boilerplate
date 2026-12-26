# 0139 — Supplier payment batches

Status: proposed, 2026-12-26

## Context

AP-1 asks for several supplier bills to be approved together, sent to the bank, and booked.

## Decision

- Two tables in Accounting (`ac_payment_batches`, `ac_payment_batch_lines`); no other module reads them.
- Raised, approved by a second person (also enforced by a table check, owners included), exported, confirmed. Nothing is edited: cancel and raise again.
- Money is posted only on confirmation, one payment voucher per bill paid, each allocated to its bill. Lines the bank refused post nothing.
- The batch approval stands in for payment voucher approval: confirming does not ask again.
- Live batches hold what they mean to pay, so two batches cannot pay the same amount. What is owed is rechecked at approval and at confirmation.
- The bank file is a plain CSV naming beneficiaries by party code. No account numbers are stored or written (ADR 0096).
- One branch and one currency per batch; foreign currency bills are left out.

- Amounts in the file are decimal units. An exported batch cannot be cancelled: confirm it, marking unpaid lines.

## Consequences

- Bank-specific formats need a mapping step outside the file.
- The approval is the batch's own, not the approval engine's, so it has no delegation or inbox entry yet.
