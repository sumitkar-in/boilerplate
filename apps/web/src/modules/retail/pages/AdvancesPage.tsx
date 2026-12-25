import { useCallback } from "react";
import type { ServerTableQuery } from "@boilerplate/ui-common";
import { useBranchFilter } from "../components/useBranchFilter";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import { Button, ServerListPage, useAccess } from "@boilerplate/ui-common";
import { listAdvances, type Advance } from "../api/billing";
import { AdvanceModal } from "../components/AdvanceModal";
import { ApplyAdvanceModal } from "../components/ApplyAdvanceModal";
import { moneyColumn, textColumn } from "../components/billColumns";

/** Money taken before the bill, and how much of it has been matched to bills. */
export function AdvancesPage() {
  const { t } = useTranslation();
  const { canWrite } = useAccess();
  const [adding, setAdding] = useState<{ reload: () => unknown } | null>(null);
  const [applying, setApplying] = useState<{
    advance: Advance;
    reload: () => unknown;
  } | null>(null);
  const branch = useBranchFilter<Advance>();
  const load = useCallback(
    (q: ServerTableQuery) => listAdvances(q, branch.branchId),
    [branch.branchId],
  );
  const columns = useMemo(
    () => [
      textColumn<Advance>("number", t("retail.number"), (r) => r.number),
      textColumn<Advance>("date", t("retail.date"), (r) => r.advanceDate),
      moneyColumn<Advance>(
        "amount",
        t("retail.total"),
        (r) => r.amountMinor,
        (r) => r.currency,
      ),
      moneyColumn<Advance>(
        "used",
        t("retail.billing.used"),
        (r) => r.usedMinor,
        (r) => r.currency,
      ),
    ],
    [t],
  );
  return (
    <>
      <ServerListPage<Advance>
        title={t("retail.billing.advances")}
        emptyMessage={t("retail.billing.noAdvances")}
        searchPlaceholder={t("retail.search")}
        loadFailed={t("retail.failed")}
        key={branch.branchId}
        load={load}
        columns={[...columns, ...branch.columns]}
        rowKey={(r) => r.id}
        toolbar={(reload) => (
          <>
            {branch.filter()}
            {canWrite ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setAdding({ reload })}
              >
                <Plus size={14} aria-hidden="true" />
                {t("retail.billing.newAdvance")}
              </Button>
            ) : undefined}
          </>
        )}
        actions={(r, reload) =>
          canWrite && BigInt(r.usedMinor) < BigInt(r.amountMinor) ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setApplying({ advance: r, reload })}
            >
              {t("retail.billing.apply")}
            </Button>
          ) : null
        }
      />
      {adding && (
        <AdvanceModal
          onClose={() => setAdding(null)}
          onDone={() => void adding.reload()}
        />
      )}
      {applying && (
        <ApplyAdvanceModal
          advance={applying.advance}
          onClose={() => setApplying(null)}
          onDone={() => void applying.reload()}
        />
      )}
    </>
  );
}
