import { useRef, useState } from "react";
import {
  postVoucher,
  type EntryKind,
  type PostedVoucher,
} from "../../api/vouchers";
import {
  buildLines,
  problemWith,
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
) {
  const [date, setDate] = useState(today);
  const [narration, setNarration] = useState("");
  const [branchId, setBranchId] = useState("");
  const [state, setState] = useState<EntryState>(fresh);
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

  return {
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
