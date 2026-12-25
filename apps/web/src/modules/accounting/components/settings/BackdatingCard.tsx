import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Card,
  Input,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { getAccountingSettings, setBackdating } from "../../api/drafts";

/** How many days back a voucher may be entered by hand. Empty means no limit. */
export function BackdatingCard({ canConfigure }: { canConfigure: boolean }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const load = useCallback(() => getAccountingSettings(), []);
  const { data, reload } = useAsyncData(load, t("accounting.loadFailed"));
  const [days, setDays] = useState<string | null>(null);
  const value = days ?? String(data?.backdateDays ?? "");

  async function save() {
    try {
      await setBackdating(value === "" ? null : Number(value));
      setDays(null);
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
    <Card title={t("accounting.backdating.title")}>
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <Input
          label={t("accounting.backdating.days")}
          type="number"
          min={0}
          value={value}
          disabled={!canConfigure}
          onChange={(e) => setDays(e.target.value)}
        />
        {canConfigure && (
          <Button variant="outline" onClick={() => void save()}>
            {t("accounting.receivables.save")}
          </Button>
        )}
      </div>
    </Card>
  );
}
