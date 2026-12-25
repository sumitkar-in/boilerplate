import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Card,
  Input,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import {
  getLowStockSettings,
  setLowStockSettings,
  type LowStockSettings,
} from "../api/lowStock";

/** Who is mailed when an item falls to its reorder level. */
export function LowStockCard({ canConfigure }: { canConfigure: boolean }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { data, reload } = useAsyncData(
    getLowStockSettings,
    t("inventory.loadFailed"),
  );
  const [draft, setDraft] = useState<{ enabled: boolean; text: string }>();
  const value = draft ?? {
    enabled: data?.enabled ?? false,
    text: data?.recipients.join(", ") ?? "",
  };

  async function save() {
    const body: LowStockSettings = {
      enabled: value.enabled,
      recipients: value.text
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    };
    try {
      await setLowStockSettings(body);
      await reload();
      setDraft(undefined);
      showToast(t("inventory.saved"), "success");
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("inventory.loadFailed"),
        "error",
      );
    }
  }

  return (
    <Card title={t("inventory.settings.lowStockTitle")}>
      <div className="flex flex-col gap-2">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={value.enabled}
            disabled={!canConfigure}
            onChange={(e) => setDraft({ ...value, enabled: e.target.checked })}
          />
          {t("inventory.settings.lowStockEnabled")}
        </label>
        <Input
          label={t("inventory.settings.lowStockRecipients")}
          value={value.text}
          disabled={!canConfigure}
          onChange={(e) => setDraft({ ...value, text: e.target.value })}
        />
        {canConfigure && (
          <div>
            <Button variant="primary" onClick={() => void save()}>
              {t("inventory.save")}
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
