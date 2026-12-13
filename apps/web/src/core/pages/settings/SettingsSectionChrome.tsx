import { useTranslation } from "react-i18next";
import {
  SettingsPanel,
  SettingsSaveBar as UiSettingsSaveBar,
} from "@boilerplate/ui-common";

export { SettingsPanel };

export function SettingsSaveBar({
  saving,
  loading,
  onReset,
  onSave,
}: {
  saving: boolean;
  loading: boolean;
  onReset: () => void;
  onSave: () => void;
}) {
  const { t } = useTranslation();
  return (
    <UiSettingsSaveBar
      saving={saving}
      loading={loading}
      onReset={onReset}
      onSave={onSave}
      resetLabel={t("tenantSettings.resetButton")}
      saveLabel={t("tenantSettings.saveButton")}
      savingLabel={t("tenantSettings.savingButton")}
    />
  );
}
