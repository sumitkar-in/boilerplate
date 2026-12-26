import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  BANK_ACCOUNT_TYPES,
  decimalToMinor,
  minorToDecimal,
} from "@boilerplate/contracts";
import {
  SchemaFormModal,
  useToast,
  type SchemaFieldSpec,
} from "@boilerplate/ui-common";
import type { BankAccount, BankAccountInput } from "../../api/bankAccounts";
import type { Branch } from "../../api/branches";

type Props = {
  account: BankAccount | null;
  branches: Branch[];
  currency: string;
  onClose: () => void;
  onSave: (input: BankAccountInput) => Promise<boolean>;
};

const branchKey = (id: string) => `branch:${id}`;

/** A bank account. No branch ticked means every branch may use it. The full account number is never asked for. */
export function BankAccountFormModal({
  account,
  branches,
  currency,
  onClose,
  onSave,
}: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);
  const editing = account !== null;
  const field = (
    key: string,
    extra: Partial<SchemaFieldSpec> = {},
  ): SchemaFieldSpec => ({
    key,
    label: t(`accounting.bank.${key}`),
    ...extra,
  });
  const fields: SchemaFieldSpec[] = [
    field("code", { maxLength: 40, required: !editing, disabled: editing }),
    field("name", { maxLength: 255, required: true }),
    field("accountType", {
      type: "select",
      options: BANK_ACCOUNT_TYPES.map((v) => ({
        value: v,
        label: t(`accounting.bank.types.${v}`),
      })),
    }),
    field("bankName", { maxLength: 255, required: true }),
    field("bankBranch", { maxLength: 255 }),
    field("ifsc", { maxLength: 11 }),
    field("accountLast4", { maxLength: 4, required: true }),
    field("overdraftLimit"),
    ...branches.map((b) => ({
      key: branchKey(b.id),
      label: t("accounting.bank.allowBranch", { name: b.name }),
      type: "checkbox" as const,
    })),
    ...(editing ? [field("isActive", { type: "checkbox" as const })] : []),
  ];

  async function submit(v: Record<string, unknown>) {
    const text = (k: string) => String(v[k] ?? "").trim();
    const limit = decimalToMinor(text("overdraftLimit") || "0", currency);
    if (limit === null)
      return showToast(t("accounting.parties.badAmount"), "error");
    setSaving(true);
    const common: BankAccountInput = {
      name: text("name"),
      accountType: text("accountType") as BankAccount["accountType"],
      bankName: text("bankName"),
      bankBranch: text("bankBranch"),
      accountLast4: text("accountLast4"),
      overdraftLimitMinor: limit,
      branchIds: branches.filter((b) => v[branchKey(b.id)]).map((b) => b.id),
      ...(text("ifsc") && { ifsc: text("ifsc").toUpperCase() }),
    };
    const ok = await onSave(
      editing
        ? { ...common, isActive: Boolean(v.isActive) }
        : { ...common, code: text("code") },
    );
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <SchemaFormModal
      isOpen
      title={t(editing ? "accounting.bank.edit" : "accounting.bank.new")}
      fields={fields}
      initial={{
        code: account?.code ?? "",
        name: account?.name ?? "",
        accountType: account?.accountType ?? BANK_ACCOUNT_TYPES[0],
        bankName: account?.bankName ?? "",
        bankBranch: account?.bankBranch ?? "",
        ifsc: account?.ifsc ?? "",
        accountLast4: account?.accountLast4 ?? "",
        overdraftLimit: account
          ? minorToDecimal(account.overdraftLimitMinor, currency)
          : "",
        isActive: String(account?.isActive ?? true),
        ...Object.fromEntries(
          branches.map((b) => [
            branchKey(b.id),
            String(account?.branchIds.includes(b.id) ?? false),
          ]),
        ),
      }}
      isSubmitting={saving}
      cancelLabel={t("accounting.receivables.cancel")}
      saveLabel={t("accounting.receivables.save")}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
