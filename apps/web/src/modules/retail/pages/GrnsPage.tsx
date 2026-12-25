import { useCallback } from "react";
import type { ServerTableQuery } from "@boilerplate/ui-common";
import { useBranchFilter } from "../components/useBranchFilter";
import { ServerListPage } from "@boilerplate/ui-common";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { PdfButton } from "../../../core/components/PdfButton";
import { listGrns, type Grn } from "../api/retail";
import { textColumn } from "../components/billColumns";

export function GrnsPage() {
  const { t } = useTranslation();
  const branch = useBranchFilter<Grn>();
  const load = useCallback(
    (q: ServerTableQuery) => listGrns(q, branch.branchId),
    [branch.branchId],
  );
  const columns = useMemo(
    () => [
      textColumn<Grn>("number", t("retail.number"), (r) => r.number),
      textColumn<Grn>(
        "purchase",
        t("retail.grns.purchase"),
        (r) => r.purchaseNumber,
      ),
      textColumn<Grn>("date", t("retail.date"), (r) => r.receiptDate),
    ],
    [t],
  );
  return (
    <ServerListPage<Grn>
      title={t("retail.grns.title")}
      emptyMessage={t("retail.grns.empty")}
      searchPlaceholder={t("retail.search")}
      loadFailed={t("retail.failed")}
      key={branch.branchId}
      load={load}
      columns={[...columns, ...branch.columns]}
      toolbar={() => branch.filter()}
      rowKey={(r) => r.id}
      actions={(r) => (
        <PdfButton path={`/retail/grns/${r.id}/pdf`} variant="ghost" />
      )}
    />
  );
}
