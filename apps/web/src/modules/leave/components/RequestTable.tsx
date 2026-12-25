import { LEAVE_UNITS_PER_DAY } from "@boilerplate/contracts";
import { useCallback, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  Button,
  StatusPill,
  useAsyncData,
  useServerTable,
  useToast,
  type AdvancedTableColumn,
  type StatusTone,
} from "@boilerplate/ui-common";
import type { LeaveRequestStatus } from "@boilerplate/contracts";
import {
  decide,
  listRequests,
  type Decision,
  type LeaveRequest,
  type LeaveType,
  type RequestScope,
} from "../api/leave";

const TONES: Record<LeaveRequestStatus, StatusTone> = {
  pending: "warning",
  approved: "success",
  rejected: "danger",
  cancelled: "neutral",
};

type Props = {
  scope: RequestScope;
  types: LeaveType[];
  toolbar?: ReactNode;
  onChanged?: () => void;
};

export function RequestTable({ scope, types, toolbar, onChanged }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const table = useServerTable();
  const load = useCallback(
    () => listRequests(scope, table.query),
    [scope, table.query],
  );
  const { data, loading, reload } = useAsyncData(load, t("leave.loadFailed"));

  async function act(id: string, decision: Decision) {
    try {
      await decide(id, decision);
      showToast(t("leave.saved"), "success");
      onChanged?.();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("leave.actionFailed"),
        "error",
      );
    }
    await reload();
  }

  const column = (
    key: string,
    title: string,
    getValue: (r: LeaveRequest) => string,
  ): AdvancedTableColumn<LeaveRequest> => ({
    key,
    title,
    getValue,
    filterable: false,
    sortable: false,
  });
  const button = (row: LeaveRequest, decision: Decision, label: string) => (
    <Button size="sm" variant="ghost" onClick={() => void act(row.id, decision)}>
      {t(label)}
    </Button>
  );
  const columns: AdvancedTableColumn<LeaveRequest>[] = [
    ...(scope === "me"
      ? []
      : [column("employee", t("leave.employee"), (r) => r.employeeName)]),
    column(
      "type",
      t("leave.type"),
      (r) => types.find((x) => x.id === r.leaveTypeId)?.name ?? "",
    ),
    column("from", t("leave.from"), (r) => r.fromDate),
    column("to", t("leave.to"), (r) => r.toDate),
    column("days", t("leave.length"), (r) => String(r.units / LEAVE_UNITS_PER_DAY)),
    {
      ...column("status", t("leave.status"), (r) => r.status),
      render: (r) => (
        <StatusPill
          tone={TONES[r.status]}
          label={t(`leave.statuses.${r.status}`)}
        />
      ),
    },
    {
      ...column("actions", "", () => ""),
      render: (r) => (
        <div className="flex gap-1">
          {scope !== "me" && r.status === "pending" && (
            <>
              {button(r, "approve", "leave.approve")}
              {button(r, "reject", "leave.reject")}
            </>
          )}
          {scope !== "team" &&
            (r.status === "pending" || r.status === "approved") &&
            button(r, "cancel", "leave.cancelRequest")}
        </div>
      ),
    },
  ];

  return (
    <AdvancedDataTable<LeaveRequest>
      data={data?.rows ?? []}
      columns={columns}
      rowKey={(r) => r.id}
      isLoading={loading}
      emptyMessage={t("leave.empty")}
      toolbarActions={toolbar}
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
