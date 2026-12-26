import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Card,
  SchemaFormModal,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { getCashLedgers, getDefaults, saveDefaults, savePrint } from "../../api/approvals";
import type { Branch } from "../../api/branches";
import {
  defaultsFields,
  printFields,
  toDefaultsBody,
  type LedgerChoice,
} from "./defaultsForm";

type Props = {
  ledgers: LedgerChoice[];
  branches: Branch[];
  canConfigure: boolean;
};

/** Accounts and branch a document falls back to, the cash rule, and what printed vouchers carry. */
export function DefaultsCard({ ledgers, branches, canConfigure }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const load = useCallback(() => getDefaults(), []);
  const { data, reload } = useAsyncData(load, t("accounting.loadFailed"));
  const loadCash = useCallback(() => getCashLedgers(), []);
  const { data: cash } = useAsyncData(loadCash, t("accounting.loadFailed"));
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<"defaults" | "print">();

  async function save(work: () => Promise<unknown>) {
    setBusy(true);
    try {
      await work();
      setForm(undefined);
      await reload();
      showToast(t("accounting.chart.saved"), "success");
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.chart.saveFailed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
  }

  if (!data || !cash) return null;
  const name = (id: string | null) =>
    [...ledgers, ...cash].find((l) => l.id === id)?.name ?? "—";
  return (
    <Card title={t("accounting.defaults.title")}>
      <ul className="text-sm">
        {(
          [
            "salesLedgerId",
            "purchaseLedgerId",
            "cashLedgerId",
            "bankLedgerId",
            "badDebtLedgerId",
            "cashDifferenceLedgerId",
          ] as const
        ).map((key) => (
          <li key={key}>
            {t(`accounting.defaults.${key}`)}: {name(data[key])}
          </li>
        ))}
        <li>
          {t("accounting.defaults.blockNegativeCash")}:{" "}
          {t(
            data.blockNegativeCash
              ? "accounting.defaults.yes"
              : "accounting.defaults.no",
          )}
        </li>
      </ul>
      {canConfigure && (
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setForm("defaults")}>
            {t("accounting.defaults.edit")}
          </Button>
          <Button variant="outline" onClick={() => setForm("print")}>
            {t("accounting.defaults.editPrint")}
          </Button>
        </div>
      )}
      {form && (
        <SchemaFormModal
          isOpen
          isSubmitting={busy}
          title={t(
            form === "print"
              ? "accounting.defaults.editPrint"
              : "accounting.defaults.edit",
          )}
          fields={
            form === "print"
              ? printFields(t)
              : defaultsFields(t, ledgers, cash, branches)
          }
          initial={Object.fromEntries(
            Object.entries(
              form === "print" ? data.print : { ...data, print: undefined },
            ).map(([k, v]) => [k, String(v ?? "")]),
          )}
          saveLabel={t("accounting.receivables.save")}
          cancelLabel={t("accounting.approvals.cancel")}
          onClose={() => setForm(undefined)}
          onSubmit={(values) =>
            void save(() =>
              form === "print"
                ? savePrint(values)
                : saveDefaults(toDefaultsBody(values)),
            )
          }
        />
      )}
    </Card>
  );
}
