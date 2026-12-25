import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { decimalToMinor } from "@boilerplate/contracts";
import {
  SchemaFormModal,
  useToast,
  type SchemaFieldSpec,
} from "@boilerplate/ui-common";
import type { ChartLedger } from "../../api";
import { mergeLedger, postLedgerOpening } from "../../api/setup";

export type LedgerAction = { kind: "opening" | "merge"; ledger: ChartLedger };

type Props = {
  action: LedgerAction;
  /** Every other ledger, to merge into. */
  ledgers: ChartLedger[];
  currency: string | null;
  onClose: () => void;
  onDone: () => void;
};

const today = () => new Date().toISOString().slice(0, 10);

/** Opening balance of a ledger, or merging it into another one. */
export function LedgerActionDialog(p: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);
  const key = useRef(`ledger-${crypto.randomUUID()}`);
  const { kind, ledger } = p.action;
  const date: SchemaFieldSpec = {
    key: "date",
    label: t("accounting.reports.date"),
    required: true,
  };
  const fields: SchemaFieldSpec[] =
    kind === "opening"
      ? [
          date,
          {
            key: "side",
            label: t("accounting.ledgerActions.side"),
            type: "select",
            options: [
              { value: "debit", label: t("accounting.chart.debit") },
              { value: "credit", label: t("accounting.chart.credit") },
            ],
          },
          {
            key: "amount",
            label: t("accounting.reports.amount"),
            required: true,
          },
        ]
      : [
          date,
          {
            key: "targetId",
            label: t("accounting.ledgerActions.target"),
            type: "select",
            required: true,
            options: [
              { value: "", label: t("accounting.documents.selectLedger") },
              ...p.ledgers
                .filter(
                  (l) =>
                    l.id !== ledger.id &&
                    l.isActive &&
                    l.nature === ledger.nature,
                )
                .map((l) => ({ value: l.id, label: `${l.code} ${l.name}` })),
            ],
          },
        ];

  async function submit(v: Record<string, unknown>) {
    const on = String(v.date ?? "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(on))
      return showToast(t("accounting.parties.opening.badDate"), "error");
    const amountMinor =
      kind === "opening" && p.currency
        ? decimalToMinor(String(v.amount ?? "").trim(), p.currency)
        : null;
    if (kind === "opening" && (!amountMinor || amountMinor === "0"))
      return showToast(t("accounting.parties.badAmount"), "error");
    setSaving(true);
    try {
      if (kind === "opening")
        await postLedgerOpening(ledger.id, {
          date: on,
          side: v.side as "debit" | "credit",
          amountMinor: amountMinor as string,
          idempotencyKey: key.current,
        });
      else
        await mergeLedger(ledger.id, {
          date: on,
          targetId: String(v.targetId),
          idempotencyKey: key.current,
        });
      showToast(t("accounting.chart.saved"), "success");
      p.onDone();
      p.onClose();
    } catch (e) {
      key.current = `ledger-${crypto.randomUUID()}`;
      showToast(
        e instanceof Error ? e.message : t("accounting.chart.saveFailed"),
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <SchemaFormModal
      isOpen
      title={t(`accounting.ledgerActions.${kind}`, { name: ledger.name })}
      fields={fields}
      initial={{ date: today(), side: "debit", amount: "", targetId: "" }}
      isSubmitting={saving}
      cancelLabel={t("accounting.receivables.cancel")}
      saveLabel={t("accounting.receivables.save")}
      onClose={p.onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
