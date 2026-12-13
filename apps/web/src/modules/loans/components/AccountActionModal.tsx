import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { SchemaFormModal, useToast } from "@boilerplate/ui-common";
import { actOnAccount, type AccountAction } from "../api/loans";
import { today } from "./money";

/** Disburse, repay or prepay: a date, and an amount for the last two. The key is kept so a retry cannot post twice. */
export function AccountActionModal({
  accountId,
  action,
  onClose,
  onDone,
}: {
  accountId: string;
  action: AccountAction;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);
  const key = useRef(`loans-${action}-${crypto.randomUUID()}`);

  async function submit(v: Record<string, unknown>) {
    setSaving(true);
    try {
      await actOnAccount(accountId, action, {
        date: String(v.date).trim(),
        amountMinor:
          action === "disburse" ? undefined : String(v.amountMinor).trim(),
        idempotencyKey: key.current,
      });
      showToast(t(`loans.actions.${action}Done`), "success");
      onDone();
      onClose();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("loans.loadFailed"),
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <SchemaFormModal
      isOpen
      title={t(`loans.actions.${action}`)}
      cancelLabel={t("loans.cancel")}
      saveLabel={t(`loans.actions.${action}`)}
      isSubmitting={saving}
      initial={{ date: today() }}
      fields={[
        {
          key: "date",
          label: t("loans.actions.date"),
          required: true,
          placeholder: "YYYY-MM-DD",
        },
        ...(action === "disburse"
          ? []
          : [
              {
                key: "amountMinor",
                label: t("loans.actions.amount"),
                required: true,
                placeholder: t("loans.minorHint"),
              },
            ]),
      ]}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
