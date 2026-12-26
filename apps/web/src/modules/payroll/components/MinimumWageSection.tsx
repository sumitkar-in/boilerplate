import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useAccess } from "@boilerplate/ui-common";
import { MinimumWageModal } from "./MinimumWageModal";

/** Entering a state's notified minimum wages; the rows appear with the other dated rules. */
export function MinimumWageSection({ onSaved }: { onSaved: () => void }) {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const [open, setOpen] = useState(false);
  if (!canConfigure) return null;
  return (
    <>
      <Button className="mb-4" variant="ghost" onClick={() => setOpen(true)}>
        {t("payroll.minimumWage.add")}
      </Button>
      {open && (
        <MinimumWageModal onClose={() => setOpen(false)} onDone={onSaved} />
      )}
    </>
  );
}
