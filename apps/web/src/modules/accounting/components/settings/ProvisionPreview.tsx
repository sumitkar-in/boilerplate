import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Input, MoneyDisplay, useToast } from "@boilerplate/ui-common";
import {
  bookProvision,
  previewProvision,
  type Provision,
} from "../../api/receivableCare";

/** What the rates call for on a date, and a draft journal for the difference. */
export function ProvisionPreview({ canWrite }: { canWrite: boolean }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [asOf, setAsOf] = useState(() => new Date().toISOString().slice(0, 10));
  const [found, setFound] = useState<Provision>();

  async function run(work: () => Promise<unknown>) {
    try {
      await work();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.documents.failed"),
        "error",
      );
    }
  }
  const book = () =>
    run(async () => {
      await bookProvision(asOf);
      showToast(t("accounting.care.booked"), "success");
      setFound(undefined);
    });

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-2">
        <Input
          type="date"
          label={t("accounting.reports.date")}
          value={asOf}
          onChange={(e) => {
            setAsOf(e.target.value);
            setFound(undefined);
          }}
        />
        <Button
          variant="outline"
          onClick={() =>
            void run(async () => setFound(await previewProvision(asOf)))
          }
        >
          {t("accounting.care.preview")}
        </Button>
      </div>
      {found && (
        <dl className="flex flex-wrap gap-4">
          {(["requiredMinor", "bookedMinor", "adjustmentMinor"] as const).map(
            (key) => (
              <div key={key}>
                <dt>{t(`accounting.care.${key}`)}</dt>
                <dd>
                  {found.currency ? (
                    <MoneyDisplay
                      minorUnits={found[key]}
                      currency={found.currency}
                    />
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
            ),
          )}
        </dl>
      )}
      {canWrite && found && found.adjustmentMinor !== "0" && (
        <div>
          <Button variant="primary" onClick={() => void book()}>
            {t("accounting.care.book")}
          </Button>
        </div>
      )}
    </div>
  );
}
