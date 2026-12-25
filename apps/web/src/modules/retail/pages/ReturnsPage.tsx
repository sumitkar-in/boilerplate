import { useCallback } from "react";
import type { ServerTableQuery } from "@boilerplate/ui-common";
import { useBranchFilter } from "../components/useBranchFilter";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { ServerListPage } from "@boilerplate/ui-common";
import { PdfButton } from "../../../core/components/PdfButton";
import {
  listReturns,
  type ReturnDocument,
  type ReturnKind,
} from "../api/returns";
import { moneyColumn, textColumn } from "../components/billColumns";

const LOADERS = {
  sales: listReturns("sales"),
  purchase: listReturns("purchase"),
};

/** Posted returns. A new one starts from its bill or purchase. */
function ReturnsPage({ kind }: { kind: ReturnKind }) {
  const { t } = useTranslation();
  const branch = useBranchFilter<ReturnDocument>();
  const load = useCallback(
    (q: ServerTableQuery) => LOADERS[kind](q, branch.branchId),
    [kind, branch.branchId],
  );
  const columns = useMemo(
    () => [
      textColumn<ReturnDocument>("number", t("retail.number"), (r) => r.number),
      textColumn<ReturnDocument>(
        "source",
        t(`retail.returns.source.${kind}`),
        (r) => r.sourceNumber,
      ),
      textColumn<ReturnDocument>("date", t("retail.date"), (r) => r.returnDate),
      textColumn<ReturnDocument>(
        "reason",
        t("retail.returns.reason"),
        (r) => r.reason,
      ),
      moneyColumn<ReturnDocument>(
        "total",
        t("retail.total"),
        (r) => r.totalMinor,
        (r) => r.currency,
      ),
    ],
    [t, kind],
  );
  return (
    <ServerListPage<ReturnDocument>
      title={t(`retail.returns.list.${kind}`)}
      emptyMessage={t(`retail.returns.empty.${kind}`)}
      searchPlaceholder={t("retail.search")}
      loadFailed={t("retail.failed")}
      key={branch.branchId}
      load={load}
      columns={[...columns, ...branch.columns]}
      toolbar={() => branch.filter()}
      rowKey={(r) => r.id}
      actions={(r) => (
        <PdfButton
          path={`/retail/${kind}-returns/${r.id}/pdf`}
          variant="ghost"
        />
      )}
    />
  );
}

export const SalesReturnsPage = () => <ReturnsPage kind="sales" />;
export const PurchaseReturnsPage = () => <ReturnsPage kind="purchase" />;
