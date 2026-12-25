import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@boilerplate/ui-common";
import { claimCompOff } from "../api/leave";
import { FormModal } from "./FormModal";

/** Claim time off for a weekly off or holiday that was worked. */
export function CompOffButton({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        {t("leave.compOff")}
      </Button>
      {open && (
        <FormModal
          title={t("leave.compOff")}
          fields={[
            {
              key: "workedOn",
              label: t("leave.workedOn"),
              required: true,
              placeholder: "YYYY-MM-DD",
            },
            { key: "halfDay", label: t("leave.halfDay"), type: "checkbox" },
            { key: "reason", label: t("leave.reason"), type: "textarea" },
          ]}
          onSubmit={claimCompOff}
          onClose={() => setOpen(false)}
          onDone={onDone}
        />
      )}
    </>
  );
}
