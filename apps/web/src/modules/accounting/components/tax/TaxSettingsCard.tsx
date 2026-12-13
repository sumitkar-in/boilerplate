import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Card,
  Checkbox,
  Select,
  useToast,
} from "@boilerplate/ui-common";
import {
  putTaxSettings,
  type RoundingMode,
  type TaxSettings,
} from "../../api/tax";

const MODES: RoundingMode[] = [
  "HALF_UP",
  "HALF_EVEN",
  "HALF_DOWN",
  "UP",
  "DOWN",
  "CEILING",
  "FLOOR",
];
const SCHEMES = ["regular", "simplified", "group"] as const;
import { TaxCountryFields } from "./TaxCountryFields";

const UNSET = "";

type Props = {
  settings: TaxSettings;
  canConfigure: boolean;
  onSaved: () => void;
};

/** Company jurisdiction, scheme, price-inclusive default and rounding. Empty means "not chosen yet". */
export function TaxSettingsCard({ settings, canConfigure, onSaved }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [country, setCountry] = useState(settings.country ?? UNSET);
  const [jurisdiction, setJurisdiction] = useState(
    settings.jurisdictionCode ?? "",
  );
  const [scheme, setScheme] = useState<string>(settings.scheme ?? UNSET);
  const [inclusive, setInclusive] = useState(
    settings.priceInclusiveDefault ?? false,
  );
  const [mode, setMode] = useState<string>(settings.roundingMode ?? UNSET);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      await putTaxSettings({
        ...(country ? { country } : {}),
        ...(jurisdiction ? { jurisdictionCode: jurisdiction.trim() } : {}),
        ...(scheme ? { scheme: scheme as (typeof SCHEMES)[number] } : {}),
        priceInclusiveDefault: inclusive,
        ...(mode ? { roundingMode: mode as RoundingMode } : {}),
      });
      showToast(t("accounting.tax.settingsSaved"), "success");
      onSaved();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.tax.failed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={t("accounting.tax.settingsTitle")}>
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 [&_.ui-field]:mb-0!">
          <TaxCountryFields
            country={country}
            onCountry={(c) => {
              setCountry(c);
              setJurisdiction("");
            }}
            jurisdiction={jurisdiction}
            onJurisdiction={setJurisdiction}
            disabled={!canConfigure}
          />
          <Select
            label={t("accounting.tax.scheme")}
            value={scheme}
            disabled={!canConfigure}
            options={[
              { value: UNSET, label: t("accounting.tax.notChosen") },
              ...SCHEMES.map((s) => ({
                value: s,
                label: t(`accounting.tax.schemes.${s}`),
              })),
            ]}
            onChange={(e) => setScheme(e.target.value)}
          />
          <Select
            label={t("accounting.tax.rounding")}
            value={mode}
            disabled={!canConfigure}
            options={[
              {
                value: UNSET,
                label: t("accounting.tax.presetMode", {
                  mode: t(
                    `accounting.tax.roundingModes.${settings.effectiveRoundingMode}`,
                  ),
                }),
              },
              ...MODES.map((m) => ({
                value: m,
                label: t(`accounting.tax.roundingModes.${m}`),
              })),
            ]}
            onChange={(e) => setMode(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Checkbox
            label={t("accounting.tax.priceInclusive")}
            checked={inclusive}
            disabled={!canConfigure}
            onChange={(e) => setInclusive(e.target.checked)}
          />
          {canConfigure && (
            <Button size="sm" isLoading={busy} onClick={() => void save()}>
              {t("accounting.receivables.save")}
            </Button>
          )}
        </div>
        <p className="text-xs text-[var(--text-muted)] m-0">
          {t("accounting.tax.lockNote")}
        </p>
      </div>
    </Card>
  );
}
