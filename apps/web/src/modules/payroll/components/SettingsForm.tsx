import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PAYROLL_TDS_REGIMES } from "@boilerplate/contracts";
import {
  SchemaFormModal,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { allLedgers, putSettings, type PayrollSettings } from "../api/payroll";

const ROUNDING = ["HALF_UP", "HALF_EVEN", "HALF_DOWN", "UP", "DOWN"];

/** The tenant's payroll defaults: rounding, tax regime, financial year start, professional tax state and approval rule. */
export function SettingsForm({
  settings,
  onClose,
  onDone,
}: {
  settings: PayrollSettings;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("payroll.loadFailed");
  const { data: ledgers } = useAsyncData(allLedgers, failed);
  const [saving, setSaving] = useState(false);

  async function submit(v: Record<string, unknown>) {
    setSaving(true);
    try {
      await putSettings({
        roundingMode: v.roundingMode,
        tdsRegime: v.tdsRegime,
        fyStartMonth: Number(v.fyStartMonth),
        proofCutoffMonth: v.proofCutoffMonth
          ? Number(v.proofCutoffMonth)
          : null,
        ptState: String(v.ptState).trim(),
        employerTan:
          String(v.employerTan ?? "")
            .trim()
            .toUpperCase() || undefined,
        employerPan:
          String(v.employerPan ?? "")
            .trim()
            .toUpperCase() || undefined,
        separateApprover: v.separateApprover === true,
        netPayableLedgerId: String(v.netPayableLedgerId ?? "") || undefined,
        loanRecoveryLedgerId: String(v.loanRecoveryLedgerId ?? "") || undefined,
        advanceLedgerId: String(v.advanceLedgerId ?? "") || undefined,
        advanceMaxInstalments: Number(v.advanceMaxInstalments) || undefined,
        weeklyPayPercent: Number(v.weeklyPayPercent) || undefined,
        complianceAlertEmails: String(v.complianceAlertEmails ?? "")
          .split(/[\s,;]+/)
          .filter(Boolean),
        complianceAlertDays: Number(v.complianceAlertDays),
      });
      showToast(t("payroll.saved"), "success");
      onDone();
      onClose();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <SchemaFormModal
      isOpen
      title={t("payroll.settings.title")}
      cancelLabel={t("payroll.cancel")}
      saveLabel={t("payroll.save")}
      isSubmitting={saving}
      columns={2}
      initial={{
        roundingMode: settings.roundingMode,
        tdsRegime: settings.tdsRegime,
        fyStartMonth: String(settings.fyStartMonth),
        ptState: settings.ptState,
        employerTan: settings.employerTan ?? "",
        employerPan: settings.employerPan ?? "",
        separateApprover: String(settings.separateApprover),
        proofCutoffMonth: String(settings.proofCutoffMonth ?? ""),
        netPayableLedgerId: settings.netPayableLedgerId,
        loanRecoveryLedgerId: settings.loanRecoveryLedgerId,
        advanceLedgerId: settings.advanceLedgerId,
        advanceMaxInstalments: String(settings.advanceMaxInstalments),
        weeklyPayPercent: String(settings.weeklyPayPercent),
        complianceAlertEmails: settings.complianceAlertEmails.join(", "),
        complianceAlertDays: String(settings.complianceAlertDays),
      }}
      fields={[
        {
          key: "roundingMode",
          label: t("payroll.settings.roundingMode"),
          type: "select",
          required: true,
          options: ROUNDING.map((r) => ({ value: r, label: r })),
        },
        {
          key: "tdsRegime",
          label: t("payroll.settings.tdsRegime"),
          type: "select",
          required: true,
          options: PAYROLL_TDS_REGIMES.map((r) => ({ value: r, label: r })),
        },
        {
          key: "fyStartMonth",
          label: t("payroll.settings.fyStartMonth"),
          type: "number",
          required: true,
        },
        { key: "employerTan", label: t("payroll.settings.employerTan") },
        { key: "employerPan", label: t("payroll.settings.employerPan") },
        {
          key: "proofCutoffMonth",
          label: t("payroll.settings.proofCutoffMonth"),
          type: "number",
        },
        {
          key: "ptState",
          label: t("payroll.settings.ptState"),
          required: true,
          placeholder: "WB",
        },
        {
          key: "loanRecoveryLedgerId",
          label: t("payroll.settings.loanRecoveryLedgerId"),
          type: "select",
          colSpan: 2,
          options: [
            { value: "", label: t("payroll.none") },
            ...(ledgers ?? []).map((l) => ({
              value: l.id,
              label: `${l.code} ${l.name}`,
            })),
          ],
        },
        {
          key: "advanceLedgerId",
          label: t("payroll.settings.advanceLedgerId"),
          type: "select",
          colSpan: 2,
          options: [
            { value: "", label: t("payroll.none") },
            ...(ledgers ?? []).map((l) => ({
              value: l.id,
              label: `${l.code} ${l.name}`,
            })),
          ],
        },
        {
          key: "advanceMaxInstalments",
          label: t("payroll.settings.advanceMaxInstalments"),
        },
        {
          key: "weeklyPayPercent",
          label: t("payroll.settings.weeklyPayPercent"),
          type: "number",
        },
        {
          key: "complianceAlertEmails",
          label: t("payroll.settings.complianceAlertEmails"),
          colSpan: 2,
        },
        {
          key: "complianceAlertDays",
          label: t("payroll.settings.complianceAlertDays"),
          type: "number",
        },
        {
          key: "netPayableLedgerId",
          label: t("payroll.settings.netPayableLedgerId"),
          type: "select",
          colSpan: 2,
          options: [
            { value: "", label: t("payroll.none") },
            ...(ledgers ?? []).map((l) => ({
              value: l.id,
              label: `${l.code} ${l.name}`,
            })),
          ],
        },
        {
          key: "separateApprover",
          label: t("payroll.settings.separateApprover"),
          type: "checkbox",
          colSpan: 2,
        },
      ]}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
