import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  Button,
  useAsyncData,
  useServerTable,
  useToast,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import { decidePending, listPending, type PendingApproval } from "../api/leave";
import { useConflicts } from "./useConflicts";

/** Leave waiting for the signed-in person, from the shared approval engine. */
type Props = {
  subject: "leave.request" | "leave.comp-off" | "leave.holiday-claim";
  onDecided?: () => void;
};

export function PendingTable({ subject, onDecided }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const table = useServerTable();
  const load = useCallback(
    () => listPending(subject, table.query),
    [subject, table.query],
  );
  const { data, loading, reload } = useAsyncData(load, t("leave.loadFailed"));

  async function act(id: string, decision: "approve" | "reject") {
    try {
      await decidePending(id, decision);
      showToast(t("leave.saved"), "success");
      onDecided?.();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("leave.actionFailed"),
        "error",
      );
    }
    await reload();
  }

  const away = useConflicts(subject, data?.rows);

  const columns: AdvancedTableColumn<PendingApproval>[] = [
    {
      key: "title",
      title: t(`leave.subjects.${subject.split(".")[1]}`),
      getValue: (r) => r.title,
      filterable: false,
      sortable: false,
    },
    ...(subject === "leave.request"
      ? [
          {
            key: "away",
            title: t("leave.alsoAway"),
            getValue: (r: PendingApproval) =>
              (away[r.subjectId] ?? [])
                .map((a) => `${a.name} (${a.fromDate} – ${a.toDate})`)
                .join(", "),
            filterable: false,
            sortable: false,
          },
        ]
      : []),
    {
      key: "actions",
      title: "",
      getValue: () => "",
      filterable: false,
      sortable: false,
      render: (r) => (
        <div className="flex gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void act(r.id, "approve")}
          >
            {t("leave.approve")}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void act(r.id, "reject")}
          >
            {t("leave.reject")}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <AdvancedDataTable<PendingApproval>
      data={data?.rows ?? []}
      columns={columns}
      rowKey={(r) => r.id}
      isLoading={loading}
      emptyMessage={t("leave.nothingPending")}
      pagination={{
        page: table.page,
        pageSize: table.pageSize,
        total: data?.total ?? 0,
        onPageChange: table.setPage,
        onPageSizeChange: table.setPageSize,
      }}
    />
  );
}
