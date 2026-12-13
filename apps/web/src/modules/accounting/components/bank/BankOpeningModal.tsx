import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { decimalToMinor } from "@boilerplate/contracts";
import {
  SchemaFormModal,
  useToast,
  type SchemaFieldSpec,
} from "@boilerplate/ui-common";
import { postBankOpening, type BankAccount } from "../../api/bankAccounts";
import { branchField } from "../branches/branchField";
import { useBranches } from "../branches/useBranches";

type Props = { account: BankAccount; onClose: () => void };

/** The balance at the start of the books, as a dated opening voucher. One per account; reverse it to correct. */
export function BankOpeningModal({ account, onClose }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);
  const key = useRef(`bank-open-${crypto.randomUUID()}`);
  const { branches, restricted } = useBranches(true);
  const fields: SchemaFieldSpec[] = [
    {
      key: "date",
      label: t("accounting.parties.opening.date"),
      required: true,
    },
    {
      key: "side",
      label: t("accounting.bank.openingSide"),
      type: "select",
      options: (["debit", "credit"] as const).map((v) => ({
        value: v,
        label: t(`accounting.bank.sides.${v}`),
      })),
    },
    {
      key: "amount",
      label: t("accounting.parties.opening.amount", {
        currency: account.currency,
      }),
      required: true,
    },
    ...branchField(t, branches, restricted),
  ];

  async function submit(v: Record<string, unknown>) {
    const date = String(v.date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
      return showToast(t("accounting.parties.opening.badDate"), "error");
    const amountMinor = decimalToMinor(
      String(v.amount ?? "").trim(),
      account.currency,
    );
    if (!amountMinor || amountMinor === "0")
      return showToast(t("accounting.parties.badAmount"), "error");
    setSaving(true);
    try {
      const doc = await postBankOpening(account.id, {
        date,
        side: v.side as "debit" | "credit",
        amountMinor,
        ...(v.branchId ? { branchId: String(v.branchId) } : {}),
        idempotencyKey: key.current,
      });
      showToast(
        t("accounting.parties.opening.posted", { number: doc.number }),
        "success",
      );
      onClose();
    } catch (e) {
      key.current = `bank-open-${crypto.randomUUID()}`;
      showToast(
        e instanceof Error ? e.message : t("accounting.loadFailed"),
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <SchemaFormModal
      isOpen
      title={t("accounting.bank.openingTitle", { name: account.name })}
      fields={fields}
      initial={{ date: "", side: "debit", amount: "" }}
      isSubmitting={saving}
      cancelLabel={t("accounting.receivables.cancel")}
      saveLabel={t("accounting.receivables.save")}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
