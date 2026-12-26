import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import {
  Card,
  useAccess,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import {
  getReceivableCare,
  saveReceivableCare,
  type ReceivableCare,
} from "../../api/receivableCare";
import type { LedgerChoice } from "./defaultsForm";
import { ProvisionPreview } from "./ProvisionPreview";
import { ReceivableCareForm } from "./ReceivableCareForm";

type Props = { ledgers: LedgerChoice[]; canConfigure: boolean };

/** Bad debt provision rates and the days at which overdue customers are reminded. */
export function ReceivableCareCard({ ledgers, canConfigure }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { canWrite } = useAccess();
  const load = useCallback(() => getReceivableCare(), []);
  const { data, reload } = useAsyncData(load, t("accounting.loadFailed"));

  async function save(body: Omit<ReceivableCare, "buckets">) {
    try {
      await saveReceivableCare(body);
      await reload();
      showToast(t("accounting.chart.saved"), "success");
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.chart.saveFailed"),
        "error",
      );
    }
  }
  if (!data) return null;
  return (
    <Card title={t("accounting.care.title")}>
      <div className="flex flex-col gap-4 text-sm">
        <p>{t("accounting.care.help")}</p>
        <ReceivableCareForm
          initial={data}
          ledgers={ledgers}
          canConfigure={canConfigure}
          onSave={(body) => void save(body)}
        />
        <ProvisionPreview canWrite={canWrite} />
      </div>
    </Card>
  );
}
