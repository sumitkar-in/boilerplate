import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Card,
  Select,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { listLedgers } from "../../api/documents";
import { installWithholdingSections } from "../../api/withholding";

/** Adds the sample sections, posting to the liability ledgers chosen here. */
export function WithholdingSetup() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const load = useCallback(() => listLedgers(), []);
  const { data } = useAsyncData(load, t("accounting.loadFailed"));
  const [tdsLedgerId, setTds] = useState("");
  const [tcsLedgerId, setTcs] = useState("");
  const options = [
    { value: "", label: t("accounting.tax.notChosen") },
    ...(data?.rows ?? [])
      .filter((l) => l.nature === "liability")
      .map((l) => ({ value: l.id, label: `${l.code} ${l.name}` })),
  ];

  async function install() {
    try {
      const { added } = await installWithholdingSections({
        tdsLedgerId,
        tcsLedgerId,
      });
      showToast(t("accounting.withholding.added", { added }), "success");
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.tax.failed"),
        "error",
      );
    }
  }

  return (
    <Card title={t("accounting.withholding.setup")}>
      <p className="text-xs text-[var(--text-muted)] mt-0">
        {t("accounting.withholding.unverified")}
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <Select
          label={t("accounting.withholding.tdsLedger")}
          value={tdsLedgerId}
          options={options}
          onChange={(e) => setTds(e.target.value)}
        />
        <Select
          label={t("accounting.withholding.tcsLedger")}
          value={tcsLedgerId}
          options={options}
          onChange={(e) => setTcs(e.target.value)}
        />
        <Button
          size="sm"
          disabled={!tdsLedgerId || !tcsLedgerId}
          onClick={() => void install()}
        >
          {t("accounting.withholding.install")}
        </Button>
      </div>
    </Card>
  );
}
