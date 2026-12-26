import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Trash2 } from "lucide-react";
import {
  AsyncBoundary,
  Button,
  Modal,
  MoneyDisplay,
  useToast,
} from "@boilerplate/ui-common";
import { saveBudget, type Budget, type BudgetLine } from "../../api/budgets";
import { BudgetLineAdder } from "./BudgetLineAdder";
import { lineKey, lineName, useBudgetOptions } from "./useBudgetOptions";

type Props = {
  /** A draft being changed; absent for a new budget. */
  budget?: Budget & { lines: BudgetLine[] };
  onClose: () => void;
  onSaved: () => void;
};

export function BudgetForm({ budget, onClose, onSaved }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [name, setName] = useState(budget?.name ?? "");
  const [yearStart, setYearStart] = useState(budget?.fiscalYearStart ?? "");
  const [lines, setLines] = useState<BudgetLine[]>(budget?.lines ?? []);
  const { data, loading, error, reload } = useBudgetOptions();
  const groups = [...new Map(lines.map((l) => [lineKey(l), l])).values()];
  const totalOf = (key: string) =>
    lines
      .filter((l) => lineKey(l) === key)
      .reduce((sum, l) => sum + BigInt(l.amountMinor), 0n)
      .toString();

  async function save() {
    try {
      await saveBudget(budget?.id ?? null, {
        name: name.trim(),
        fiscalYearStart: yearStart,
        lines: lines.map((l) => ({
          ledgerId: l.ledgerId,
          costCentreId: l.costCentreId ?? undefined,
          branchId: l.branchId ?? undefined,
          periodStart: l.periodStart,
          periodEnd: l.periodEnd,
          amountMinor: l.amountMinor,
        })),
      });
      showToast(t("accounting.petty.done"), "success");
      onSaved();
      onClose();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.drafts.failed"),
        "error",
      );
    }
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t(`accounting.budgets.${budget ? "edit" : "create"}`)}
    >
      <AsyncBoundary
        loading={loading}
        error={error}
        onRetry={() => void reload()}
        errorTitle={t("accounting.loadFailed")}
        retryLabel={t("accounting.documents.retry")}
      >
        {data?.currency && (
          <div className="flex flex-col gap-3 text-sm">
            <label>
              {t("accounting.recurring.name")}
              <input
                className="ui-input"
                value={name}
                maxLength={120}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label>
              {t("accounting.budgets.yearStart")}
              <input
                type="date"
                className="ui-input"
                value={yearStart}
                onChange={(e) => setYearStart(e.target.value)}
              />
            </label>
            <BudgetLineAdder
              options={data}
              yearStart={yearStart}
              onAdd={(added) =>
                setLines([
                  ...lines.filter((l) => lineKey(l) !== lineKey(added[0])),
                  ...added,
                ])
              }
            />
            <ul>
              {groups.map((g) => (
                <li key={lineKey(g)} className="flex items-center gap-2">
                  <span>{lineName(data, g)}</span>
                  <MoneyDisplay
                    minorUnits={totalOf(lineKey(g))}
                    currency={data.currency!}
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={t("accounting.documents.removeItem")}
                    onClick={() =>
                      setLines(lines.filter((l) => lineKey(l) !== lineKey(g)))
                    }
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
            <div>
              <Button
                variant="primary"
                disabled={!name.trim() || !yearStart || lines.length === 0}
                onClick={() => void save()}
              >
                {t("accounting.entries.save")}
              </Button>
            </div>
          </div>
        )}
      </AsyncBoundary>
    </Modal>
  );
}
