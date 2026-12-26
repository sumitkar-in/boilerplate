import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  AdvancedDataTable,
  Button,
  ErrorState,
  MoneyDisplay,
  Select,
  useAccess,
  useAsyncData,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import { listSettlements } from "../api/receivables";
import { getSettings } from "../api/settings";
import { PayAdvanceDialog } from "../components/receivables/PayAdvanceDialog";
import { RefundDialog } from "../components/receivables/RefundDialog";
import { usePagedList } from "../components/receivables/usePagedList";

type Row = Awaited<ReturnType<typeof listSettlements>>["rows"][number];
const DAY_MS = 86_400_000;
const AMOUNTS = ["amountMinor", "appliedMinor", "unappliedMinor"] as const;
/** Module level so the filter object keeps its identity between renders. */
const SIDES = {
  payable: { direction: "payable", advances: "true" },
  receivable: { direction: "receivable", advances: "true" },
} as const;
const age = (date: string) =>
  Math.max(0, Math.floor((Date.now() - Date.parse(date)) / DAY_MS));

/** Money paid or received from a party that is not yet set against a bill. */
export function AdvancesPage() {
  const { t } = useTranslation();
  const [side, setSide] = useState<keyof typeof SIDES>("payable");
  const { table, data, loading, error, reload } = usePagedList(
    listSettlements,
    SIDES[side],
    t("accounting.loadFailed"),
  );
  const { canWrite } = useAccess();
  const [refunding, setRefunding] = useState<Row>();
  const [paying, setPaying] = useState(false);
  const currency = useAsyncData(
    useCallback(async () => (await getSettings()).baseCurrency ?? "", []),
    t("accounting.loadFailed"),
  ).data;
  const plain = { sortable: false, filterable: false } as const;
  const columns: AdvancedTableColumn<Row>[] = [
    {
      key: "party",
      title: t("accounting.advances.party"),
      ...plain,
      getValue: (r) => r.partyName,
    },
    {
      key: "voucher",
      title: t("accounting.itc.voucher"),
      ...plain,
      getValue: (r) => `${r.number} · ${r.voucherDate}`,
    },
    {
      key: "age",
      title: t("accounting.advances.age"),
      ...plain,
      getValue: (r) => String(age(r.voucherDate)),
    },
    ...AMOUNTS.map((key) => ({
      key,
      title: t(`accounting.advances.${key}`),
      ...plain,
      getValue: (r: Row) => r[key],
      render: (r: Row) => (
        <MoneyDisplay minorUnits={r[key]} currency={r.currency} />
      ),
    })),
    {
      key: "actions",
      title: "",
      ...plain,
      getValue: () => "",
      render: (r) =>
        canWrite && (
          <Button size="sm" variant="ghost" onClick={() => setRefunding(r)}>
            {t("accounting.advances.refund")}
          </Button>
        ),
    },
  ];

  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("accounting.advances.title")}
    >
      <div className="ui-page-body">
        {error && <ErrorState title={error} onRetry={() => void reload()} />}
        <div className="flex flex-wrap items-end gap-3 px-4 py-2 text-sm">
          <Select
            label={t("accounting.advances.side")}
            value={side}
            options={[
              { value: "payable", label: t("accounting.advances.paid") },
              {
                value: "receivable",
                label: t("accounting.advances.received"),
              },
            ]}
            onChange={(e) => {
              setSide(e.target.value as keyof typeof SIDES);
              table.setPage(0);
            }}
          />
          {canWrite && currency && (
            <Button variant="outline" onClick={() => setPaying(true)}>
              {t("accounting.advances.payTitle")}
            </Button>
          )}
          <Link to="../settlements">{t("accounting.advances.adjust")}</Link>
        </div>
        {paying && currency && (
          <PayAdvanceDialog
            currency={currency}
            onClose={() => setPaying(false)}
            onDone={() => void reload()}
          />
        )}
        {refunding && (
          <RefundDialog
            key={`${refunding.voucherId}:${refunding.lineNo}`}
            advance={refunding}
            onClose={() => setRefunding(undefined)}
            onDone={() => void reload()}
          />
        )}
        <AdvancedDataTable<Row>
          data={data?.rows ?? []}
          columns={columns}
          rowKey={(r) => `${r.voucherId}:${r.lineNo}`}
          isLoading={loading}
          emptyMessage={t("accounting.advances.empty")}
          enableToolbar={false}
          pagination={{
            page: table.page,
            pageSize: table.pageSize,
            total: data?.total ?? 0,
            onPageChange: table.setPage,
            onPageSizeChange: table.setPageSize,
          }}
        />
      </div>
    </section>
  );
}
