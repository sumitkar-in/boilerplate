import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useToast } from "@boilerplate/ui-common";
import { leaveSettings, saveLeaveSettings } from "../api/leave";
import { FormModal } from "./FormModal";

/** How many optional holidays each person may take a year. */
export function HolidayQuotaButton() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [quota, setQuota] = useState<number | null>(null);

  async function open() {
    try {
      setQuota((await leaveSettings()).optionalHolidayQuota);
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("leave.loadFailed"),
        "error",
      );
    }
  }

  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => void open()}>
        {t("leave.optional.quota")}
      </Button>
      {quota !== null && (
        <FormModal
          title={t("leave.optional.quota")}
          initial={{ optionalHolidayQuota: String(quota) }}
          fields={[
            {
              key: "optionalHolidayQuota",
              label: t("leave.optional.quota"),
              type: "number",
              required: true,
            },
          ]}
          onSubmit={(v) =>
            saveLeaveSettings({
              optionalHolidayQuota: Number(v.optionalHolidayQuota),
            })
          }
          onClose={() => setQuota(null)}
          onDone={() => undefined}
        />
      )}
    </>
  );
}
