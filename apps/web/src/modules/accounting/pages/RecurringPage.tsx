import { useState } from "react";
import { useTranslation } from "react-i18next";
import { History, Pause, Pencil, Play } from "lucide-react";
import {
  AdvancedDataTable,
  Button,
  ErrorState,
  StatusPill,
  useAccess,
  useToast,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import {
  listRecurring,
  pauseRecurring,
  type Recurring,
} from "../api/recurring";
import { usePagedList } from "../components/receivables/usePagedList";
import { RunsDialog } from "../components/recurring/RunsDialog";
import { ScheduleDialog } from "../components/recurring/ScheduleDialog";

const NO_FILTERS = {};

/** Schedules made from drafts. */
export function RecurringPage() {
  const { t } = useTranslation();
  const { canWrite } = useAccess();
  const { showToast } = useToast();
  const [runs, setRuns] = useState<string>();
  const [editing, setEditing] = useState<Recurring>();
  const { table, data, loading, error, reload } = usePagedList(
    listRecurring,
    NO_FILTERS,
    t("accounting.loadFailed"),
  );
  async function toggle(row: Recurring) {
    try {
      await pauseRecurring(row.id, !row.paused);
      await reload();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.drafts.failed"),
        "error",
      );
    }
  }
  const plain = { sortable: false, filterable: false } as const;
  const text = (
    key: string,
    title: string,
    getValue: (r: Recurring) => string,
  ): AdvancedTableColumn<Recurring> => ({ key, title, ...plain, getValue });
  const columns: AdvancedTableColumn<Recurring>[] = [
    text("name", t("accounting.recurring.name"), (r) => r.name),
    text("kind", t("accounting.recurring.kind"), (r) =>
      t(`accounting.voucherTypes.kinds.${r.kind}`),
    ),
    text("frequency", t("accounting.recurring.frequency"), (r) =>
      t(`accounting.recurring.frequencies.${r.frequency}`),
    ),
    text("next", t("accounting.recurring.next"), (r) => r.nextDate ?? ""),
    {
      key: "state",
      title: t("accounting.drafts.status"),
      ...plain,
      getValue: (r) => r.lastError ?? "",
      render: (r) => {
        const state = r.lastError
          ? "failed"
          : !r.nextDate
            ? "ended"
            : r.paused
              ? "paused"
              : "active";
        return (
          <StatusPill
            label={t(`accounting.recurring.states.${state}`)}
            tone={state === "failed" ? "danger" : "neutral"}
          />
        );
      },
    },
    {
      key: "actions",
      title: "",
      ...plain,
      getValue: () => "",
      render: (r) => (
        <div className="flex justify-end gap-1">
          <Button
            size="sm"
            variant="ghost"
            aria-label={t("accounting.recurring.history")}
            onClick={() => setRuns(r.id)}
          >
            <History size={14} aria-hidden="true" />
          </Button>
          {canWrite && (
            <Button
              size="sm"
              variant="ghost"
              aria-label={t("accounting.recurring.edit")}
              onClick={() => setEditing(r)}
            >
              <Pencil size={14} aria-hidden="true" />
            </Button>
          )}
          {canWrite && r.nextDate && (
            <Button
              size="sm"
              variant="ghost"
              aria-label={t(
                `accounting.recurring.${r.paused ? "resume" : "pause"}`,
              )}
              onClick={() => void toggle(r)}
            >
              {r.paused ? (
                <Play size={14} aria-hidden="true" />
              ) : (
                <Pause size={14} aria-hidden="true" />
              )}
            </Button>
          )}
        </div>
      ),
    },
  ];
  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("accounting.recurring.title")}
    >
      <div className="ui-page-body">
        {error && <ErrorState title={error} onRetry={() => void reload()} />}
        <AdvancedDataTable<Recurring>
          data={data?.rows ?? []}
          columns={columns}
          rowKey={(r) => r.id}
          isLoading={loading}
          emptyMessage={t("accounting.recurring.empty")}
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
      {editing && (
        <ScheduleDialog
          key={editing.id}
          row={editing}
          onClose={() => setEditing(undefined)}
          onDone={() => void reload()}
        />
      )}
      {runs && (
        <RunsDialog key={runs} id={runs} onClose={() => setRuns(undefined)} />
      )}
    </section>
  );
}
