import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Card, Input, useToast } from "@boilerplate/ui-common";
import { putAgeingEdges, type AccountingSettings } from "../../api/settings";

type Props = {
  settings: AccountingSettings;
  canConfigure: boolean;
  onSaved: () => void;
};

const toText = (edges: readonly number[]) => edges.join(", ");
const parse = (text: string) => text.split(",").map((s) => Number(s.trim()));

/** The ageing bucket edges, in days past due. Empty or reset goes back to the default. */
export function AgeingEdgesCard({ settings, canConfigure, onSaved }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [text, setText] = useState(
    toText(settings.ageingEdges ?? settings.defaultAgeingEdges),
  );
  const [busy, setBusy] = useState(false);

  async function save(edges: number[] | null) {
    setBusy(true);
    try {
      const saved = await putAgeingEdges(edges);
      setText(toText(saved.ageingEdges ?? saved.defaultAgeingEdges));
      showToast(t("accounting.settings.saved"), "success");
      onSaved();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.settings.failed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={t("accounting.settings.ageingTitle")}>
      <div className="flex flex-col gap-3">
        <p className="ui-field__hint">
          {t("accounting.settings.ageingHint", {
            default: toText(settings.defaultAgeingEdges),
          })}
        </p>
        <div className="flex flex-wrap gap-4">
          <Input
            label={t("accounting.settings.ageingEdges")}
            value={text}
            disabled={!canConfigure}
            onChange={(e) => setText(e.target.value)}
          />
        </div>
        {canConfigure && (
          <div className="flex gap-2">
            <Button isLoading={busy} onClick={() => void save(parse(text))}>
              {t("accounting.receivables.save")}
            </Button>
            <Button
              variant="outline"
              disabled={busy || settings.ageingEdges === null}
              onClick={() => void save(null)}
            >
              {t("accounting.settings.reset")}
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
