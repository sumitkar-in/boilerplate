import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Card, Input, useToast } from "@boilerplate/ui-common";
import { putTaxSettings, type TaxSettings } from "../../api/tax";

type Props = {
  settings: TaxSettings;
  canConfigure: boolean;
  onSaved: () => void;
};

/** While a letter of undertaking is valid, SEZ and export sales carry no tax. */
export function LutCard({ settings, canConfigure, onSaved }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [lutNumber, setNumber] = useState(settings.lutNumber ?? "");
  const [lutValidFrom, setFrom] = useState(settings.lutValidFrom ?? "");
  const [lutValidTo, setTo] = useState(settings.lutValidTo ?? "");

  async function save() {
    try {
      await putTaxSettings({
        lutNumber: lutNumber.trim(),
        ...(lutValidFrom ? { lutValidFrom } : {}),
        ...(lutValidTo ? { lutValidTo } : {}),
      });
      showToast(t("accounting.tax.settingsSaved"), "success");
      onSaved();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.tax.failed"),
        "error",
      );
    }
  }

  return (
    <Card title={t("accounting.tax.lutTitle")}>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Input
          label={t("accounting.tax.lutNumber")}
          value={lutNumber}
          disabled={!canConfigure}
          onChange={(e) => setNumber(e.target.value)}
        />
        <Input
          label={t("accounting.tax.lutFrom")}
          type="date"
          value={lutValidFrom}
          disabled={!canConfigure}
          onChange={(e) => setFrom(e.target.value)}
        />
        <Input
          label={t("accounting.tax.lutTo")}
          type="date"
          value={lutValidTo}
          disabled={!canConfigure}
          onChange={(e) => setTo(e.target.value)}
        />
      </div>
      {canConfigure && (
        <Button size="sm" onClick={() => void save()}>
          {t("accounting.receivables.save")}
        </Button>
      )}
    </Card>
  );
}
