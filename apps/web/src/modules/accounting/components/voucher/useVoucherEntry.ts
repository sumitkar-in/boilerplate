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
import { localDay } from "@boilerplate/ui-common";

const today = () => localDay();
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
  const [reference, setReference] = useState(initial?.reference ?? "");
  const [instrumentNo, setInstrumentNo] = useState(initial?.instrumentNo ?? "");
  const [instrumentDate, setInstrumentDate] = useState(
    initial?.instrumentDate ?? "",
  );
  const [branchId, setBranchId] = useState(initial?.branchId ?? "");
  const [state, setState] = useState<EntryState>(
    () =>
      (initial && stateFrom(kind, initial.lines, () => nextKey++)) || fresh(),
  );
  const [saving, setSaving] = useState(false);
  const attempt = useRef<{ body: string; key: string } | null>(null);
  const patch = (p: Partial<EntryState>) => setState((s) => ({ ...s, ...p }));

  /** What a draft stores too: it has no key, because posting derives one from the draft. */
  const fields = (): DraftInput => ({
    voucherTypeId,
    voucherDate: date,
    currency,
    ...(narration.trim() && { narration: narration.trim() }),
    ...(reference.trim() && { reference: reference.trim() }),
    ...(branchId && { branchId }),
    ...((kind === "payment" || kind === "receipt") && {
      ...(instrumentNo.trim() && { instrumentNo: instrumentNo.trim() }),
      ...(instrumentDate && { instrumentDate }),
    }),
    lines: buildLines(kind, state),
  });
  const body = (key: string) => ({ ...fields(), idempotencyKey: key });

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
    setReference("");
    setInstrumentNo("");
    setInstrumentDate("");
    setState(fresh());
  }

  // A draft this form cannot show as it is (made through the API) must not be saved over with a blank one.
  const [unsupported] = useState(
    () => !!initial && !stateFrom(kind, initial.lines, () => 0),
  );

  return {
    unsupported,
    draft: fields,
    date,
    setDate,
    narration,
    setNarration,
    reference,
    setReference,
    instrumentNo,
    setInstrumentNo,
    instrumentDate,
    setInstrumentDate,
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
