import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { decimalToMinor, minorToDecimal } from "@boilerplate/contracts";
import {
  SchemaFormModal,
  useAsyncData,
  useToast,
  type SchemaFieldSpec,
} from "@boilerplate/ui-common";
import type { Party } from "../../api/receivables";
import { getPartyCredit, putPartyCredit } from "../../api/partyCredit";
import { getSettings } from "../../api/settings";

type Props = { party: Party; canWrite: boolean; onClose: () => void };

/** Credit limit (in the base currency) and credit days. The limit only warns on a sales invoice. */
export function PartyCreditDialog({ party, canWrite, onClose }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);
  const { data } = useAsyncData(
    useCallback(
      async () => ({
        credit: await getPartyCredit(party.id),
        currency: (await getSettings()).baseCurrency,
      }),
      [party.id],
    ),
    t("accounting.loadFailed"),
  );
  if (!data) return null;
  const { credit, currency } = data;

  const fields: SchemaFieldSpec[] = [
    {
      key: "limit",
      label: t("accounting.parties.creditLimit", { currency: currency ?? "" }),
      disabled: !canWrite || !currency,
    },
    {
      key: "days",
      label: t("accounting.parties.creditDays"),
      type: "number",
      disabled: !canWrite,
    },
  ];

  async function submit(v: Record<string, unknown>) {
    setSaving(true);
    try {
      const limitText = String(v.limit ?? "").trim();
      const daysText = String(v.days ?? "").trim();
      const limit =
        limitText && currency ? decimalToMinor(limitText, currency) : null;
      if (limitText && limit === null)
        throw new Error(t("accounting.parties.badAmount"));
      await putPartyCredit(party.id, {
        creditLimitMinor: limit,
        creditDays: daysText === "" ? null : Number(daysText),
      });
      showToast(t("accounting.parties.creditSaved"), "success");
      onClose();
    } catch (e) {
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
      title={t("accounting.parties.creditTitle", { name: party.name })}
      fields={fields}
      initial={{
        limit:
          credit.creditLimitMinor && credit.currency
            ? minorToDecimal(credit.creditLimitMinor, credit.currency)
            : "",
        days: credit.creditDays === null ? "" : String(credit.creditDays),
      }}
      isSubmitting={saving}
      cancelLabel={t("accounting.receivables.cancel")}
      saveLabel={t("accounting.receivables.save")}
      onClose={onClose}
      onSubmit={canWrite ? (v) => void submit(v) : onClose}
    />
  );
}
