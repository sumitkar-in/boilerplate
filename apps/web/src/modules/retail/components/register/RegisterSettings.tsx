import { useTranslation } from "react-i18next";
import {
  SearchableSelect,
  Switch,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { ledgerRefs } from "../../api/refs";
import {
  getSettings,
  saveSettings,
  type RetailSettings,
} from "../../api/retail";

const LEDGERS = [
  ["cashDifferenceLedgerId", "differenceLedger"],
  ["cashMovementLedgerId", "movementLedger"],
] as const;

export function RegisterSettings() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("retail.failed");
  const { data, reload } = useAsyncData(getSettings, failed);
  const { data: ledgers } = useAsyncData(ledgerRefs, failed);
  if (!data) return null;

  async function save(patch: Partial<RetailSettings>) {
    try {
      await saveSettings(patch);
      await reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  }

  return (
    <div className="flex max-w-md flex-col gap-3 [&_.ui-field]:mb-0">
      <Switch
        checked={data.requireRegister}
        onChange={(requireRegister) => void save({ requireRegister })}
        label={t("retail.register.require")}
      />
      {LEDGERS.map(([field, label]) => (
        <SearchableSelect
          key={field}
          label={t(`retail.register.${label}`)}
          value={data[field] ?? ""}
          options={[
            { value: "", label: t("retail.choose") },
            ...(ledgers ?? []).map((l) => ({ value: l.id, label: l.name })),
          ]}
          onValueChange={(v) => {
            if (v) void save({ [field]: v });
          }}
        />
      ))}
    </div>
  );
}
