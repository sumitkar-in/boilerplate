import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Input, Select } from "@boilerplate/ui-common";
import type { Scope, TaxRateInput } from "../../api/tax";
import { percentToBp } from "./percent";

const SCOPES: Scope[] = ["always", "within", "between"];

type Props = {
  taxCodeId: string;
  onAdd: (input: TaxRateInput) => Promise<boolean>;
};

/** Adds one dated rate. A wrong rate is corrected by adding a later one: rates are never edited. */
export function RateForm({ taxCodeId, onAdd }: Props) {
  const { t } = useTranslation();
  const [component, setComponent] = useState("");
  const [label, setLabel] = useState("");
  const [scope, setScope] = useState<Scope>("always");
  const [percent, setPercent] = useState("");
  const [from, setFrom] = useState("");
  const [busy, setBusy] = useState(false);
  const bp = percentToBp(percent);
  const valid =
    /^[a-z][a-z0-9-]{0,23}$/.test(component) &&
    label.trim() !== "" &&
    bp !== null &&
    from !== "";

  async function add() {
    if (bp === null) return;
    setBusy(true);
    const ok = await onAdd({
      taxCodeId,
      component,
      label: label.trim(),
      scope,
      rateBp: bp,
      effectiveFrom: from,
    });
    setBusy(false);
    if (ok) {
      setComponent("");
      setLabel("");
      setPercent("");
    }
  }

  return (
    <div className="flex flex-wrap items-end gap-3 pt-3">
      <Input
        label={t("accounting.tax.component")}
        value={component}
        onChange={(e) => setComponent(e.target.value)}
        maxLength={24}
      />
      <Input
        label={t("accounting.tax.label")}
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        maxLength={64}
      />
      <Select
        label={t("accounting.tax.scope")}
        value={scope}
        options={SCOPES.map((s) => ({
          value: s,
          label: t(`accounting.tax.scopes.${s}`),
        }))}
        onChange={(e) => setScope(e.target.value as Scope)}
      />
      <Input
        label={t("accounting.tax.percent")}
        value={percent}
        inputMode="decimal"
        onChange={(e) => setPercent(e.target.value)}
        error={
          percent && bp === null
            ? t("accounting.tax.percentInvalid")
            : undefined
        }
      />
      <Input
        label={t("accounting.tax.effectiveFrom")}
        type="date"
        value={from}
        onChange={(e) => setFrom(e.target.value)}
      />
      <div className="ui-field">
        <Button
          disabled={!valid || busy}
          isLoading={busy}
          onClick={() => void add()}
        >
          {t("accounting.tax.addRate")}
        </Button>
      </div>
    </div>
  );
}
