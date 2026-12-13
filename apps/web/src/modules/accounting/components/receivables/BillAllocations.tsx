import { useCallback, useRef, useState } from "react";
import { Undo2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  AsyncBoundary,
  Button,
  ConfirmDialog,
  MoneyDisplay,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import {
  listBillAllocations,
  reverseAllocation,
  type Bill,
  type BillAllocation,
} from "../../api/receivables";

type Props = { bill: Bill; canUndo: boolean; onChanged: () => void };

/** What was applied to a bill, with Undo on the live ones. An undo adds a mirror row; nothing is deleted. */
export function BillAllocations({ bill, canUndo, onChanged }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const load = useCallback(() => listBillAllocations(bill.id), [bill.id]);
  const { data, loading, error, reload } = useAsyncData(
    load,
    t("accounting.loadFailed"),
  );
  const [target, setTarget] = useState<BillAllocation | null>(null);
  const key = useRef(`undo-${crypto.randomUUID()}`);

  async function undo(a: BillAllocation) {
    setTarget(null);
    try {
      await reverseAllocation(a.id, key.current);
      showToast(t("accounting.bills.undone"), "success");
      key.current = `undo-${crypto.randomUUID()}`;
      await reload();
      onChanged();
    } catch (e) {
      key.current = `undo-${crypto.randomUUID()}`;
      showToast(
        e instanceof Error ? e.message : t("accounting.bills.undoFailed"),
        "error",
      );
    }
  }

  return (
    <section aria-label={t("accounting.bills.allocations")}>
      <h3 className="text-sm font-semibold">
        {t("accounting.bills.allocations")}
      </h3>
      <AsyncBoundary
        loading={loading}
        error={error}
        onRetry={() => void reload()}
        errorTitle={t("accounting.loadFailed")}
        retryLabel={t("accounting.documents.retry")}
      >
        {(data ?? []).length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">
            {t("accounting.bills.noAllocations")}
          </p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {(data ?? []).map((a) => (
              <li
                key={a.id}
                className="flex items-center justify-between gap-3 text-sm"
              >
                <span>
                  {a.settlementVoucherNumber} · {a.allocatedOn}
                  {a.reversedAt && (
                    <em className="ml-2 text-[var(--text-muted)]">
                      {t("accounting.bills.undoneOn", {
                        date: a.reversedAt.slice(0, 10),
                      })}
                    </em>
                  )}
                </span>
                <span className="inline-flex items-center gap-2">
                  <MoneyDisplay
                    minorUnits={a.amountMinor}
                    currency={a.currency}
                  />
                  {canUndo && a.undoable && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setTarget(a)}
                    >
                      <Undo2 size={14} aria-hidden="true" />
                      {t("accounting.bills.undo")}
                    </Button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </AsyncBoundary>
      <ConfirmDialog
        isOpen={target !== null}
        title={t("accounting.bills.undoTitle")}
        message={t("accounting.bills.undoMessage", {
          number: target?.settlementVoucherNumber ?? "",
        })}
        onCancel={() => setTarget(null)}
        onConfirm={() => target && void undo(target)}
      />
    </section>
  );
}
