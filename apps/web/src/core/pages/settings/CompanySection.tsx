import { useCallback, useEffect, useState } from "react";
import { Building2 } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useToast } from "@boilerplate/ui-common";
import { SettingsPanel, SettingsSaveBar } from "./SettingsSectionChrome";
import { BasicFields } from "./company/BasicFields";
import { ContactFields } from "./company/ContactFields";
import { RegistrationFields } from "./company/RegistrationFields";
import {
  getCompany,
  saveCompany,
  toDraft,
  type CompanyDraft,
} from "./company/companyApi";
import type { FieldsProps } from "./company/fieldTypes";

/** The company behind the tenant: basic information, contact and location, and registrations. */
export function CompanySection() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [saved, setSaved] = useState<CompanyDraft | null>(null);
  const [draft, setDraft] = useState<CompanyDraft | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = toDraft(await getCompany());
      setSaved(d);
      setDraft(d);
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("tenantSettings.company.loadFailed"),
        "error",
      );
    }
  }, [showToast, t]);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function save() {
    if (!draft) return;
    setSaving(true);
    try {
      const d = toDraft(await saveCompany(draft));
      setSaved(d);
      setDraft(d);
      showToast(t("tenantSettings.company.saved"), "success");
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("tenantSettings.company.loadFailed"),
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  const props: FieldsProps | null = draft && {
    draft,
    disabled: saving,
    set: (key, value) => setDraft({ ...draft, [key]: value }),
  };
  const group = (title: string, body: React.ReactNode) => (
    <fieldset className="mb-6">
      <legend className="mb-2 font-semibold">{t(title)}</legend>
      {body}
    </fieldset>
  );

  return (
    <SettingsPanel
      title={t("tenantSettings.company.title")}
      icon={<Building2 size={20} />}
    >
      <p className="mb-4 text-sm">
        {t("tenantSettings.company.brandingNote")}{" "}
        <Link to="../branding">{t("tenantSettings.sectionBranding")}</Link>
      </p>
      {props && (
        <>
          {group("tenantSettings.company.basic", <BasicFields {...props} />)}
          {group(
            "tenantSettings.company.contact",
            <ContactFields {...props} />,
          )}
          {group(
            "tenantSettings.company.registrations",
            <RegistrationFields {...props} />,
          )}
        </>
      )}
      <SettingsSaveBar
        saving={saving}
        loading={draft === null}
        onReset={() => setDraft(saved)}
        onSave={() => void save()}
      />
    </SettingsPanel>
  );
}
