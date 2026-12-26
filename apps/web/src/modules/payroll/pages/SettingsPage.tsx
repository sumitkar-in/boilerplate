import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Download } from "lucide-react";
import {
  AdvancedDataTable,
  Button,
  useAccess,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import {
  getSettings,
  installRules,
  listRules,
  type PayRule,
} from "../api/payroll";
import { CompanyTans } from "../components/CompanyTans";
import { col } from "../components/col";
import { SettingsForm } from "../components/SettingsForm";
import { ShiftAllowanceSection } from "../components/ShiftAllowanceSection";
import { MinimumWageSection } from "../components/MinimumWageSection";

/** Payroll defaults, and the dated statutory rules every run reads. Presets are planning defaults until verified. */
export function SettingsPage() {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const { showToast } = useToast();
  const failed = t("payroll.loadFailed");
  const { data: settings, reload } = useAsyncData(getSettings, failed);
  const { data: rules, reload: reloadRules } = useAsyncData(listRules, failed);
  const [editing, setEditing] = useState(false);

  async function install() {
    try {
      const r = await installRules();
      showToast(t("payroll.settings.installed", { n: r.installed }), "success");
      void reloadRules();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  }

  const columns = [
    col<PayRule>("key", t("payroll.settings.ruleKey"), (r) => r.key),
    col<PayRule>(
      "from",
      t("payroll.settings.effectiveFrom"),
      (r) => r.effectiveFrom,
    ),
    col<PayRule>("verified", t("payroll.settings.verified"), (r) =>
      t(r.verified ? "payroll.yes" : "payroll.settings.planning"),
    ),
    col<PayRule>("source", t("payroll.settings.source"), (r) => r.source ?? ""),
  ];
  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("payroll.settings.title")}
    >
      <div className="ui-page-body">
        {settings && (
          <p>
            {t("payroll.settings.roundingMode")}: {settings.roundingMode} ·{" "}
            {t("payroll.settings.tdsRegime")}: {settings.tdsRegime} ·{" "}
            {t("payroll.settings.ptState")}: {settings.ptState} ·{" "}
            {t("payroll.settings.separateApprover")}:{" "}
            {t(settings.separateApprover ? "payroll.yes" : "payroll.no")}
          </p>
        )}
        {canConfigure && settings && (
          <Button className="mb-4" onClick={() => setEditing(true)}>
            {t("payroll.edit")}
          </Button>
        )}
        {canConfigure && <CompanyTans />}
        <ShiftAllowanceSection
          rules={rules ?? []}
          onSaved={() => void reloadRules()}
        />
        <MinimumWageSection onSaved={() => void reloadRules()} />
        <h3>{t("payroll.settings.rules")}</h3>
        <AdvancedDataTable<PayRule>
          data={rules ?? []}
          columns={columns}
          rowKey={(r) => r.id}
          emptyMessage={t("payroll.settings.noRules")}
          toolbarActions={
            canConfigure ? (
              <Button size="sm" onClick={() => void install()}>
                <Download size={14} aria-hidden="true" />
                {t("payroll.settings.install")}
              </Button>
            ) : undefined
          }
        />
      </div>
      {editing && settings && (
        <SettingsForm
          settings={settings}
          onClose={() => setEditing(false)}
          onDone={() => void reload()}
        />
      )}
    </section>
  );
}
