import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useToast } from "@boilerplate/ui-common";
import { captureRules, updateSettings } from "../api/attendance";
import { FormModal } from "./FormModal";

/** Who is emailed when a coming shift is short of people. */
export function ShortageAlertSettings() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [current, setCurrent] = useState<Record<string, string> | null>(null);

  async function open() {
    try {
      const s = await captureRules();
      setCurrent({
        emails: s.shortageAlertEmails.join(", "),
        days: String(s.shortageAlertDays),
      });
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("attendance.failed"),
        "error",
      );
    }
  }

  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => void open()}>
        {t("attendance.shortageAlerts.title")}
      </Button>
      {current && (
        <FormModal
          title={t("attendance.shortageAlerts.title")}
          initial={current}
          fields={[
            { key: "emails", label: t("attendance.shortageAlerts.emails") },
            {
              key: "days",
              label: t("attendance.shortageAlerts.days"),
              type: "number",
            },
          ]}
          onSubmit={(v) =>
            updateSettings({
              shortageAlertEmails: String(v.emails ?? "")
                .split(",")
                .map((x) => x.trim())
                .filter(Boolean),
              shortageAlertDays: v.days ? Number(v.days) : undefined,
            })
          }
          onClose={() => setCurrent(null)}
          onDone={() => undefined}
        />
      )}
    </>
  );
}
