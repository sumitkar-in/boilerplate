import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { decimalToMinor } from "@boilerplate/contracts";
import {
  SchemaFormModal,
  useAsyncData,
  useToast,
  type SchemaFieldSpec,
} from "@boilerplate/ui-common";
import { postPartyOpening } from "../../api/partyOpening";
import type { Party } from "../../api/receivables";
import { getSettings } from "../../api/settings";
import { branchField } from "../branches/branchField";
import { useBranches } from "../branches/useBranches";

type Props = { party: Party; canWrite: boolean; onClose: () => void };

const SIDES = {
  customer: ["receivable"],
  vendor: ["payable"],
  both: ["receivable", "payable"],
} as const;

/** The party's balance at the start of the books, as a dated opening voucher. One per party; reverse it to correct. */
export function PartyOpeningDialog({ party, canWrite, onClose }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);
  const key = useRef(`open-${crypto.randomUUID()}`);
  const { branches, restricted } = useBranches(true);
  const { data } = useAsyncData(
    useCallback(async () => (await getSettings()).baseCurrency, []),
    t("accounting.loadFailed"),
  );
  if (data === undefined) return null;
  const currency = data;
  const sides = SIDES[party.kind];

  const opt = (group: string, v: string) => ({
    value: v,
    label: t(`accounting.parties.opening.${group}.${v}`),
  });
  const fields: SchemaFieldSpec[] = [
    {
      key: "date",
      label: t("accounting.parties.opening.date"),
      required: true,
    },
    {
      key: "side",
      label: t("accounting.parties.opening.side"),
      type: "select",
      options: sides.map((v) => opt("sides", v)),
    },
    {
      key: "balance",
      label: t("accounting.parties.opening.balance"),
      type: "select",
      options: ["owed", "advance"].map((v) => opt("balances", v)),
    },
    {
      key: "amount",
      label: t("accounting.parties.opening.amount", {
        currency: currency ?? "",
      }),
      required: true,
    },
    {
      key: "billNo",
      label: t("accounting.parties.opening.billNo"),
      maxLength: 64,
    },
    { key: "dueDate", label: t("accounting.documents.dueDate"), maxLength: 10 },
    ...branchField(t, branches, restricted),
  ];

  async function submit(v: Record<string, unknown>) {
    if (!currency)
      return showToast(t("accounting.documents.noBaseCurrency"), "error");
    const day = /^\d{4}-\d{2}-\d{2}$/;
    if (
      !day.test(String(v.date)) ||
      (v.dueDate && !day.test(String(v.dueDate)))
    ) {
      return showToast(t("accounting.parties.opening.badDate"), "error");
    }
    const amountMinor = decimalToMinor(String(v.amount ?? "").trim(), currency);
    if (!amountMinor || amountMinor === "0")
      return showToast(t("accounting.parties.badAmount"), "error");
    setSaving(true);
    try {
      const doc = await postPartyOpening(party.id, {
        date: String(v.date),
        side: v.side as "receivable" | "payable",
        balance: v.balance as "owed" | "advance",
        amountMinor,
        ...(v.billNo ? { billNo: String(v.billNo).trim() } : {}),
        ...(v.dueDate ? { dueDate: String(v.dueDate) } : {}),
        ...(v.branchId ? { branchId: String(v.branchId) } : {}),
        idempotencyKey: key.current,
      });
      showToast(
        t("accounting.parties.opening.posted", { number: doc.number }),
        "success",
      );
      onClose();
    } catch (e) {
      key.current = `open-${crypto.randomUUID()}`;
      showToast(
        e instanceof Error ? e.message : t("accounting.parties.failed"),
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <SchemaFormModal
      isOpen
      title={t("accounting.parties.opening.title", { name: party.name })}
      fields={fields}
      initial={{
        date: "",
        side: sides[0],
        balance: "owed",
        amount: "",
        billNo: "",
        dueDate: "",
      }}
      isSubmitting={saving}
      cancelLabel={t("accounting.receivables.cancel")}
      saveLabel={t("accounting.receivables.save")}
      onClose={onClose}
      onSubmit={canWrite ? (v) => void submit(v) : onClose}
    />
  );
}
