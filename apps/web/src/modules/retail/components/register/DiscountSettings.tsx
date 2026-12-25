import { useTranslation } from "react-i18next";
import { Input, useAsyncData, useToast } from "@boilerplate/ui-common";
import {
  getSettings,
  saveSettings,
  type RetailSettings,
} from "../../api/retail";

const FIELDS = ["memberDiscountLimitBp", "adminDiscountLimitBp"] as const;

/** The largest discount each role gives without asking; left empty there is no limit. */
export function DiscountSettings() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("retail.failed");
  const { data, reload } = useAsyncData(getSettings, failed);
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
      {FIELDS.map((field) => (
        <Input
          key={field}
          type="number"
          min={0}
          max={100}
          label={t(`retail.discountLimit.${field}`)}
          defaultValue={data[field] === null ? "" : data[field] / 100}
          onBlur={(e) => {
            const text = e.target.value.trim();
            const bp = text === "" ? null : Math.round(Number(text) * 100);
            if (bp !== data[field]) void save({ [field]: bp });
          }}
        />
      ))}
    </div>
  );
}
