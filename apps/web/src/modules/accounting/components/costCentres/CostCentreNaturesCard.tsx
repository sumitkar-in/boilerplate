import { useTranslation } from "react-i18next";
import { Card, Checkbox, useToast } from "@boilerplate/ui-common";
import { ACCOUNT_NATURES } from "@boilerplate/contracts";
import {
  getCostCentreSettings,
  setCostCentreNatures,
} from "../../api/costCentres";
import type { Nature } from "../../api";
import { useLoad } from "../../hooks";

/** Which ledger natures may carry a cost centre. At least one stays ticked. */
export function CostCentreNaturesCard({ canEdit }: { canEdit: boolean }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { data, reload } = useLoad(getCostCentreSettings);
  if (!data) return null;

  async function toggle(nature: Nature, on: boolean) {
    const next = on
      ? [...data!.natures, nature]
      : data!.natures.filter((n) => n !== nature);
    if (next.length === 0) return;
    try {
      await setCostCentreNatures(next);
      await reload();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.loadFailed"),
        "error",
      );
    }
  }

  return (
    <Card title={t("accounting.costCentres.naturesTitle")}>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        {ACCOUNT_NATURES.map((n) => (
          <Checkbox
            key={n}
            label={t(`accounting.nature.${n}`)}
            checked={data.natures.includes(n)}
            disabled={!canEdit}
            onChange={(e) => void toggle(n, e.target.checked)}
          />
        ))}
      </div>
    </Card>
  );
}
