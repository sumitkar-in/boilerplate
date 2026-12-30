import { useRef, useState } from "react";
import type { DocInput, DocItem, DocKind } from "../../api/documents";
import { postDocument, type PostedDoc } from "../../api/documents";
import type { FormStockItem } from "./StockReturnEditor";

export type FormItem = DocItem & { key: number };
export type PaidMode = "now" | "credit";

const today = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};
let nextKey = 1;
export const blankItem = (): FormItem => ({
  key: nextKey++,
  ledgerId: "",
  amountMinor: "0",
  narration: "",
});
const newIdempotencyKey = () => `doc-${crypto.randomUUID()}`;

/** Total of the item amounts in minor units, exact. */
export const totalMinor = (items: readonly DocItem[]): bigint =>
  items.reduce((s, i) => s + BigInt(i.amountMinor || "0"), 0n);

/**
 * Form state and submit for a sales invoice, purchase invoice or expense. A retry of the same content reuses
 * its idempotency key (so a double click or a lost response never posts twice); changed content gets a new one.
 */
/** Reverse charge is something a buyer does. */
export const isBuying = (kind: DocKind) =>
  kind === "purchase" || kind === "purchase_return" || kind === "expense";

/** A tax invoice can be rounded to a whole unit of its currency. */
export const canRoundOff = (kind: DocKind) =>
  kind === "sales" || kind === "purchase";

export type FormInitial = {
  date: string;
  narration?: string | null;
  input: Partial<Omit<DocInput, "kind" | "date" | "currency" | "idempotencyKey">>;
};

export function useDocumentForm(
  kind: DocKind,
  currency: string,
  initial?: FormInitial,
) {
  const was = initial?.input;
  const [date, setDate] = useState(() => initial?.date ?? today());
  const [dueDate, setDueDate] = useState(was?.dueDate ?? "");
  const [partyId, setPartyId] = useState(was?.partyId ?? "");
  const [billNo, setBillNo] = useState(was?.billNo ?? "");
  const [billDate, setBillDate] = useState(was?.billDate ?? "");
  const [paidMode, setPaidMode] = useState<PaidMode>(
    was?.partyId ? "credit" : "now",
  );
  const [paidFromLedgerId, setPaidFrom] = useState(
    was?.paidFromLedgerId ?? was?.receivedIntoLedgerId ?? "",
  );
  const [narration, setNarration] = useState(initial?.narration ?? "");
  const [priceInclusive, setPriceInclusive] = useState(
    was?.priceInclusive ?? false,
  );
  const [reverseCharge, setReverseCharge] = useState(
    was?.reverseCharge ?? false,
  );
  const [addsToInvoiceId, setAddsTo] = useState(was?.addsToInvoiceId ?? "");
  const [roundOff, setRoundOff] = useState(was?.roundOff ?? false);
  const [withholdingSection, setWithholdingSection] = useState(
    was?.withholdingSection ?? "",
  );
  const [counterpartyJurisdiction, setCounterpartyJurisdiction] = useState(
    was?.counterpartyJurisdiction ?? "",
  );
  const [branchId, setBranchId] = useState(was?.branchId ?? "");
  const [items, setItems] = useState<FormItem[]>(() =>
    was?.items?.length
      ? was.items.map((item) => ({ ...blankItem(), ...item }))
      : [blankItem()],
  );
  const [stockItems, setStockItems] = useState<FormStockItem[]>([]);
  const [saving, setSaving] = useState(false);
  const attempt = useRef<{ body: string; key: string } | null>(null);

  const isEntry = kind === "expense" || kind === "income";
  const onCredit = kind === "purchase" || (isEntry && paidMode === "credit");
  const isReturn = kind === "sales_return" || kind === "purchase_return";
  const needsParty = kind === "sales" || isReturn || onCredit;
  const total = totalMinor(items);
  /** Every item has a ledger and a positive amount. Checked on Post, not on the button: an amount field only
   * commits on blur, so a button that waited for it would stay disabled under the user's click. */
  const amountsOk = () =>
    items.every((i) => i.ledgerId && BigInt(i.amountMinor || "0") > 0n);
  const stockItemsOk = () =>
    !isReturn ||
    stockItems.every(
      (s) =>
        s.itemId !== "" &&
        s.warehouseId !== "" &&
        /^\d{1,12}(\.\d{1,4})?$/.test(s.quantity.trim()) &&
        Number(s.quantity.trim()) > 0,
    );
  const isFutureDate = () => date > today();
  const ready =
    items.length > 0 &&
    items.every((i) => i.ledgerId) &&
    (!needsParty || partyId !== "") &&
    (!onCredit || kind === "income" || billNo.trim() !== "") &&
    (!isEntry || paidMode === "credit" || paidFromLedgerId !== "");

  const hasTax = items.some((i) => i.taxCodeId);
  const build = (key: string): DocInput => ({
    kind,
    date,
    currency,
    idempotencyKey: key,
    ...(narration.trim() && { narration: narration.trim() }),
    ...(branchId && { branchId }),
    items: items.map(
      ({
        ledgerId,
        amountMinor,
        narration: n,
        taxCodeId,
        costCentreId,
        hsnCode,
        unitCode,
        quantity,
      }) => ({
        ledgerId,
        amountMinor,
        ...(n?.trim() && { narration: n.trim() }),
        ...(taxCodeId && { taxCodeId }),
        ...(costCentreId && { costCentreId }),
        ...(hsnCode?.trim() && { hsnCode: hsnCode.trim() }),
        ...(unitCode?.trim() && { unitCode: unitCode.trim().toUpperCase() }),
        ...(quantity?.trim() && { quantity: quantity.trim() }),
      }),
    ),
    ...(isReturn &&
      stockItems.length > 0 && {
        stockItems: stockItems.map(
          ({ itemId, warehouseId, quantity, unitCostMinor }) => ({
            itemId,
            warehouseId,
            quantity: quantity.trim(),
            ...(kind === "sales_return" && unitCostMinor && { unitCostMinor }),
          }),
        ),
      }),
    ...(hasTax && { priceInclusive }),
    ...(hasTax && reverseCharge && isBuying(kind) && { reverseCharge }),
    ...(hasTax &&
      (kind === "sales" ||
        kind === "sales_return" ||
        (isEntry && paidMode === "now")) &&
      counterpartyJurisdiction.trim() && {
        counterpartyJurisdiction: counterpartyJurisdiction.trim(),
      }),
    ...(dueDate &&
      (kind === "sales" || kind === "purchase" || onCredit) && { dueDate }),
    ...(roundOff && canRoundOff(kind) && { roundOff }),
    ...(kind === "sales" && addsToInvoiceId && { addsToInvoiceId }),
    ...(needsParty && { partyId }),
    ...(needsParty &&
      kind !== "income" &&
      withholdingSection && { withholdingSection }),
    ...(onCredit && kind !== "income" && { billNo: billNo.trim() }),
    ...(onCredit && kind !== "income" && billDate && { billDate }),
    ...(kind === "expense" && paidMode === "now" && { paidFromLedgerId }),
    ...(kind === "income" &&
      paidMode === "now" && { receivedIntoLedgerId: paidFromLedgerId }),
  });

  async function submit<T = PostedDoc>(
    send?: (body: DocInput) => Promise<T>,
  ): Promise<T> {
    setSaving(true);
    try {
      const probe = JSON.stringify({ ...build(""), idempotencyKey: "" });
      if (attempt.current?.body !== probe) {
        attempt.current = { body: probe, key: newIdempotencyKey() };
      }
      const body = build(attempt.current.key);
      return send ? await send(body) : ((await postDocument(body)) as T);
    } finally {
      setSaving(false);
    }
  }

  function reset() {
    attempt.current = null;
    setDueDate("");
    setBillNo("");
    setBillDate("");
    setNarration("");
    setPriceInclusive(false);
    setReverseCharge(false);
    setRoundOff(false);
    setAddsTo("");
    setWithholdingSection("");
    setCounterpartyJurisdiction("");
    setItems([blankItem()]);
    setStockItems([]);
  }

  return {
    date,
    setDate,
    branchId,
    setBranchId,
    dueDate,
    setDueDate,
    partyId,
    setPartyId: (id: string) => {
      setPartyId(id);
      // An invoice picked for one customer is not another's.
      setAddsTo("");
    },
    billNo,
    setBillNo,
    billDate,
    setBillDate,
    paidMode,
    setPaidMode,
    paidFromLedgerId,
    setPaidFrom,
    narration,
    setNarration,
    priceInclusive,
    setPriceInclusive,
    reverseCharge,
    setReverseCharge,
    addsToInvoiceId,
    setAddsTo,
    roundOff,
    setRoundOff,
    withholdingSection,
    setWithholdingSection,
    counterpartyJurisdiction,
    setCounterpartyJurisdiction,
    hasTax,
    items,
    setItems,
    stockItems,
    setStockItems,
    total,
    ready,
    amountsOk,
    stockItemsOk,
    isFutureDate,
    saving,
    onCredit,
    needsParty,
    submit,
    reset,
  };
}
