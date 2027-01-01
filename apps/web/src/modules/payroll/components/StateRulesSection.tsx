import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useAccess } from "@boilerplate/ui-common";
import { MinimumWageModal } from "./MinimumWageModal";
import { PtSlabModal } from "./PtSlabModal";

/** Entering a state's own figures; the rows appear with the other dated rules. */
export function StateRulesSection({ onSaved }: { onSaved: () => void }) {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const [open, setOpen] = useState<"minWage" | "pt" | null>(null);
  if (!canConfigure) return null;
  const close = () => setOpen(null);
  return (
    <div className="mb-4 flex max-md:flex-wrap gap-2">
      <Button variant="ghost" onClick={() => setOpen("minWage")}>
        {t("payroll.minimumWage.add")}
      </Button>
      <Button variant="ghost" onClick={() => setOpen("pt")}>
        {t("payroll.ptSlabs.add")}
      </Button>
      {open === "minWage" && (
        <MinimumWageModal onClose={close} onDone={onSaved} />
      )}
      {open === "pt" && <PtSlabModal onClose={close} onDone={onSaved} />}
    </div>
  );
}
