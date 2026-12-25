import { useRef, useState } from "react";
import type { DraftInput } from "../../api/drafts";
import {
  postVoucher,
  type EntryKind,
  type PostedVoucher,
} from "../../api/vouchers";
import {
  buildLines,
  problemWith,
  stateFrom,
  totalOf,
  type EntryRow,
  type EntryState,
} from "./voucherLines";

const today = () => new Date().toISOString().slice(0, 10);
let nextKey = 1;
export const blankRow = (): EntryRow => ({
  key: nextKey++,
  ledgerId: "",
  amountMinor: "0",
  narration: "",
});
const newKey = () => `vch-${crypto.randomUUID()}`;
const fresh = (): EntryState => ({
  items: [blankRow()],
  creditItems: [blankRow()],
  account: "",
  toAccount: "",
  amount: "0",
});

/**
 * Form state and submit for a manual voucher. A retry of the same content reuses its idempotency key (a double
 * click or a lost response never posts twice); changed content gets a new one.
 */
export function useVoucherEntry(
  kind: EntryKind,
  voucherTypeId: string,
  currency: string,
  initial?: DraftInput,
) {
  const [date, setDate] = useState(() => initial?.voucherDate ?? today());
  const [narration, setNarration] = useState(initial?.narration ?? "");
  const [branchId, setBranchId] = useState(initial?.branchId ?? "");
  const [state, setState] = useState<EntryState>(
    () =>
      (initial && stateFrom(kind, initial.lines, () => nextKey++)) || fresh(),
  );
  const [saving, setSaving] = useState(false);
  const attempt = useRef<{ body: string; key: string } | null>(null);
  const patch = (p: Partial<EntryState>) => setState((s) => ({ ...s, ...p }));

  const body = (key: string) => ({
    voucherTypeId,
    voucherDate: date,
    currency,
    idempotencyKey: key,
    ...(narration.trim() && { narration: narration.trim() }),
    ...(branchId && { branchId }),
    lines: buildLines(kind, state),
  });

  async function submit(): Promise<PostedVoucher> {
    setSaving(true);
    try {
      const probe = JSON.stringify(body(""));
      if (attempt.current?.body !== probe)
        attempt.current = { body: probe, key: newKey() };
      return await postVoucher(body(attempt.current.key));
    } finally {
      setSaving(false);
    }
  }

  function reset() {
    attempt.current = null;
    setNarration("");
    setState(fresh());
  }

  /** What a draft stores: the same voucher without a key, which posting derives from the draft. */
  const draft = (): DraftInput => {
    const { idempotencyKey: _key, ...rest } = body("");
    return rest;
  };

  return {
    draft,
    date,
    setDate,
    narration,
    setNarration,
    branchId,
    setBranchId,
    state,
    patch,
    saving,
    submit,
    reset,
    problem: () => problemWith(kind, state),
    total: totalOf(state.items),
    creditTotal: totalOf(state.creditItems),
  };
}
