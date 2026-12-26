import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { AdvancedDataTable, Select, useToast } from "@boilerplate/ui-common";
import {
  listStatementLines,
  unmatchLine,
  type LineStatus,
  type StatementLine,
} from "../../api/reconciliation";
import { usePagedList } from "../receivables/usePagedList";
import { lineColumns } from "./lineColumns";
import { MatchDialog } from "./MatchDialog";
import { BookLineDialog } from "./BookLineDialog";

type Props = {
  bankAccountId: string;
  currency: string;
  canEdit: boolean;
  onChanged: () => void;
};

/** Statement lines of one account, unmatched first by default, with matching. */
export function StatementLines({
  bankAccountId,
  currency,
  canEdit,
  onChanged,
}: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [status, setStatus] = useState<LineStatus>("unmatched");
  const [matching, setMatching] = useState<StatementLine | null>(null);
  const [booking, setBooking] = useState<StatementLine | null>(null);
  const filters = useMemo(
    () => ({ bankAccountId, status }),
    [bankAccountId, status],
  );
  const { table, data, loading, reload } = usePagedList(
    listStatementLines,
    filters,
    t("accounting.loadFailed"),
  );
  const changed = () => {
    setMatching(null);
    setBooking(null);
    void reload();
    onChanged();
  };

  async function unmatch(line: StatementLine) {
    try {
      await unmatchLine(line.id, `unmatch-${crypto.randomUUID()}`);
      changed();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.loadFailed"),
        "error",
      );
    }
  }

  return (
    <>
      <div className="max-w-xs">
        <Select
          label={t("accounting.reconciliation.show")}
          value={status}
          options={(["unmatched", "matched", "all"] as const).map((v) => ({
            value: v,
            label: t(`accounting.reconciliation.statuses.${v}`),
          }))}
          onChange={(e) => {
            table.setPage(0);
            setStatus(e.target.value as LineStatus);
          }}
        />
      </div>
      <AdvancedDataTable<StatementLine>
        data={data?.rows ?? []}
        columns={lineColumns(
          t,
          currency,
          canEdit
            ? {
                onMatch: setMatching,
                onUnmatch: (l) => void unmatch(l),
                onBook: setBooking,
              }
            : undefined,
        )}
        rowKey={(l) => l.id}
        isLoading={loading}
        emptyMessage={t("accounting.reconciliation.noLines")}
        enableToolbar={false}
        pagination={{
          page: table.page,
          pageSize: table.pageSize,
          total: data?.total ?? 0,
          onPageChange: table.setPage,
          onPageSizeChange: table.setPageSize,
        }}
      />
      {booking && (
        <BookLineDialog
          line={booking}
          currency={currency}
          onClose={() => setBooking(null)}
          onDone={changed}
        />
      )}
      {matching && (
        <MatchDialog
          bankAccountId={bankAccountId}
          line={matching}
          currency={currency}
          onClose={() => setMatching(null)}
          onMatched={changed}
        />
      )}
    </>
  );
}
