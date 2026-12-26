import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, SchemaFormModal } from "@boilerplate/ui-common";
import {
  exitSettings,
  saveExitSettings,
  type ExitSettings,
} from "../api/exits";
import { useExitAct } from "./useExitAct";

/** How much notice is asked, and who has to clear a leaver. */
export function ExitSettingsButton() {
  const { t } = useTranslation();
  const act = useExitAct();
  const [held, setHeld] = useState<ExitSettings | null>(null);
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        onClick={() => void act(async () => setHeld(await exitSettings()))}
      >
        {t("people.exits.settings")}
      </Button>
      {held && (
        <SchemaFormModal
          isOpen
          title={t("people.exits.settings")}
          cancelLabel={t("people.cancel")}
          saveLabel={t("people.save")}
          isSubmitting={false}
          initial={{
            noticeDays: String(held.noticeDays),
            areas: held.exitClearanceAreas.join("\n"),
          }}
          fields={[
            {
              key: "noticeDays",
              label: t("people.exits.noticeDays"),
              type: "number",
              required: true,
            },
            {
              key: "areas",
              label: t("people.exits.areas"),
              type: "textarea",
            },
          ]}
          onClose={() => setHeld(null)}
          onSubmit={(v) =>
            void act(() =>
              saveExitSettings({
                noticeDays: Number(v.noticeDays),
                exitClearanceAreas: String(v.areas ?? "")
                  .split("\n")
                  .map((x) => x.trim())
                  .filter(Boolean),
              }),
            ).then((ok) => ok && setHeld(null))
          }
        />
      )}
    </>
  );
}
