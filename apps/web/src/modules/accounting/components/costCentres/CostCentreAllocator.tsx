import { useTranslation } from "react-i18next";
import { Plus, Trash2 } from "lucide-react";
import { Button, MoneyInput, Select, useToast } from "@boilerplate/ui-common";
import { splitByTemplate, type CostTemplate } from "../../api/budgets";
import type { CostCentreShare } from "../../api/costCentres";

type Props = {
  shares: CostCentreShare[];
  lineMinor: string;
  currency: string;
  options: Array<{ value: string; label: string }>;
  templates: CostTemplate[];
  onChange: (shares: CostCentreShare[]) => void;
};

const amount = (v: string) => BigInt(v || "0");

/** Splits one voucher line over cost centres. The first one added takes the whole line amount. */
export function CostCentreAllocator({
  shares,
  lineMinor,
  currency,
  options,
  templates,
  onChange,
}: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const apply = (id: string) =>
    splitByTemplate(id, lineMinor)
      .then(onChange)
      .catch((e: unknown) =>
        showToast(
          e instanceof Error ? e.message : t("accounting.drafts.failed"),
          "error",
        ),
      );
  const left =
    amount(lineMinor) - shares.reduce((s, x) => s + amount(x.minor), 0n);
  const patch = (i: number, p: Partial<CostCentreShare>) =>
    onChange(shares.map((s, at) => (at === i ? { ...s, ...p } : s)));
  const add = () =>
    onChange([
      ...shares,
      { costCentreId: "", minor: (left > 0n ? left : 0n).toString() },
    ]);
  return (
    <div className="flex flex-col gap-2 ps-4 [&_.ui-field]:mb-0!">
      {shares.map((share, i) => (
        <div key={i} className="flex flex-wrap items-end gap-2">
          <Select
            label={i === 0 ? t("accounting.costCentres.one") : undefined}
            value={share.costCentreId}
            options={[
              { value: "", label: t("accounting.costCentres.choose") },
              ...options,
            ]}
            onChange={(e) => patch(i, { costCentreId: e.target.value })}
          />
          <MoneyInput
            label={i === 0 ? t("accounting.documents.amount") : undefined}
            currency={currency}
            value={share.minor}
            onChange={(minor) => patch(i, { minor })}
          />
          <Button
            size="sm"
            variant="ghost"
            aria-label={t("accounting.costCentres.remove")}
            onClick={() => onChange(shares.filter((_, at) => at !== i))}
          >
            <Trash2 size={16} aria-hidden="true" />
          </Button>
        </div>
      ))}
      <div className="flex items-center gap-3">
        <Button size="sm" variant="ghost" onClick={add}>
          <Plus size={14} aria-hidden="true" />{" "}
          {t("accounting.costCentres.add")}
        </Button>
        {templates.length > 0 && amount(lineMinor) > 0n && (
          <Select
            aria-label={t("accounting.costCentres.applySplit")}
            value=""
            options={[
              { value: "", label: t("accounting.costCentres.applySplit") },
              ...templates.map((tpl) => ({ value: tpl.id, label: tpl.name })),
            ]}
            onChange={(e) => e.target.value && void apply(e.target.value)}
          />
        )}
        {shares.length > 0 && left !== 0n && (
          <span className="text-xs text-[var(--danger)]">
            {t("accounting.costCentres.mismatch")}
          </span>
        )}
      </div>
    </div>
  );
}
