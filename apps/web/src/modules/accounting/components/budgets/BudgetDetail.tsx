import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { minorToDecimal } from "@boilerplate/contracts";
import {
  AsyncBoundary,
  Button,
  Modal,
  MoneyDisplay,
  useAccess,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { getPeriods } from "../../api";
import { budgetAction, budgetVariance, getBudget } from "../../api/budgets";
import { BudgetForm } from "./BudgetForm";
import { downloadCsv } from "./downloadCsv";
import { lineName, useBudgetOptions } from "./useBudgetOptions";

type Props = { id: string; onClose: () => void; onChanged: () => void };

/** Budget against actual, and the steps a budget can take. The server checks each again. */
export function BudgetDetail({ id, onClose, onChanged }: Props) {
  const { t } = useTranslation();
  const { canWrite } = useAccess();
  const { showToast } = useToast();
  const [editing, setEditing] = useState(false);
  const { data: options } = useBudgetOptions();
  const load = useCallback(
    async () => ({
      budget: await getBudget(id),
      rows: (await budgetVariance(id)).rows,
      currency: (await getPeriods()).baseCurrency,
    }),
    [id],
  );
  const { data, loading, error, reload } = useAsyncData(
    load,
    t("accounting.loadFailed"),
  );

  async function act(action: "submit" | "approve" | "reject" | "revise") {
    try {
      await budgetAction(id, action);
      showToast(t("accounting.petty.done"), "success");
      onChanged();
      await reload();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.drafts.failed"),
        "error",
      );
    }
  }
  const budget = data?.budget;
  const actions = !budget
    ? []
    : budget.status === "draft" && budget.isMine
      ? (["submit"] as const)
      : budget.status === "submitted" && !budget.isMine
        ? (["approve", "reject"] as const)
        : budget.status === "approved"
          ? (["revise"] as const)
          : [];

  const rowName = (r: NonNullable<typeof data>["rows"][number]) =>
    (options && lineName(options, r)) || r.ledgerName;
  const exportRows = () =>
    downloadCsv(`${budget!.name}-v${budget!.version}.csv`, [
      ["account", "period", "budget", "actual", "variance"].map((key) =>
        t(`accounting.budgets.cols.${key}`),
      ),
      ...data!.rows.map((r) => [
        rowName(r),
        `${r.periodStart} - ${r.periodEnd}`,
        minorToDecimal(r.budgetMinor, data!.currency!),
        minorToDecimal(r.actualMinor, data!.currency!),
        minorToDecimal(r.varianceMinor, data!.currency!),
      ]),
    ]);
  if (editing && budget)
    return (
      <BudgetForm
        budget={budget}
        onClose={() => setEditing(false)}
        onSaved={() => {
          onChanged();
          void reload();
        }}
      />
    );

  return (
    <Modal
      isOpen
      onClose={onClose}
      maxWidth="820px"
      title={budget ? `${budget.name} v${budget.version}` : ""}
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
            <div className="overflow-x-auto">
              <table className="ui-table w-full">
                <thead>
                  <tr>
                    {["account", "period", "budget", "actual", "variance"].map(
                      (key) => (
                        <th key={key}>{t(`accounting.budgets.cols.${key}`)}</th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr
                      key={`${r.ledgerId}:${r.costCentreId}:${r.branchId}:${r.periodStart}`}
                    >
                      <td>{rowName(r)}</td>
                      <td>
                        {r.periodStart} – {r.periodEnd}
                      </td>
                      {[r.budgetMinor, r.actualMinor, r.varianceMinor].map(
                        (minor, i) => (
                          <td key={i} className="text-right">
                            <MoneyDisplay
                              minorUnits={minor}
                              currency={data.currency!}
                            />
                            {i === 2 && r.overspent && (
                              <span role="alert">
                                {" "}
                                {t("accounting.budgets.over")}
                              </span>
                            )}
                          </td>
                        ),
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={exportRows}>
                {t("accounting.budgets.export")}
              </Button>
              {canWrite && budget?.status === "draft" && budget.isMine && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setEditing(true)}
                >
                  {t("accounting.budgets.edit")}
                </Button>
              )}
            </div>
            {canWrite && (
              <div className="flex gap-2">
                {actions.map((a) => (
                  <Button
                    key={a}
                    size="sm"
                    variant="outline"
                    onClick={() => void act(a)}
                  >
                    {t(`accounting.budgets.actions.${a}`)}
                  </Button>
                ))}
              </div>
            )}
          </div>
        )}
      </AsyncBoundary>
    </Modal>
  );
}
