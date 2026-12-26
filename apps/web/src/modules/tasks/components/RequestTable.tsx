import type { TaskRequest } from "@boilerplate/contracts";
import {
  AdvancedDataTable,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { listRequests } from "../api";
import { useAction } from "../hooks/useAction";
import { Markdown } from "./detail/Markdown";
import { RequestDecision } from "./RequestDecision";

const PAGE_SIZE = 25;

/** Your own requests, or the queue of one project. */
export function RequestTable({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const run = useAction();
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  const [data, setData] = useState<{ rows: TaskRequest[]; total: number }>({
    rows: [],
    total: 0,
  });
  const load = useCallback(async () => {
    await run(async () =>
      setData(
        await listRequests({
          projectId: projectId || undefined,
          limit: pageSize,
          offset: page * pageSize,
        }),
      ),
    );
  }, [run, projectId, page, pageSize]);
  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const plain = { sortable: false, filterable: false } as const;
  const columns: AdvancedTableColumn<TaskRequest>[] = [
    {
      key: "title",
      title: t("tasks.requests.subject"),
      ...plain,
      getValue: (r) => r.title,
      render: (r) => (
        <div>
          <strong>{r.title}</strong>
          {r.details && (
            <div className="text-sm">
              <Markdown source={r.details} />
            </div>
          )}
        </div>
      ),
    },
    {
      key: "from",
      title: t("tasks.requests.from"),
      ...plain,
      getValue: (r) => r.requesterName,
    },
    {
      key: "status",
      title: t("tasks.requests.status"),
      ...plain,
      getValue: (r) => r.status,
      render: (r) => (
        <div>
          {t(`tasks.requests.${r.status}`)}
          {r.taskKey && (
            <>
              {" "}
              <Link to={`/tasks/${r.taskKey}`}>{r.taskKey}</Link>
            </>
          )}
          {r.note && <p className="text-sm">{r.note}</p>}
        </div>
      ),
    },
    {
      key: "due",
      title: t("tasks.sla.due"),
      ...plain,
      getValue: (r) => r.decisionDueAt ?? r.finishDueAt ?? "",
      render: (r) => (
        <div className="text-sm">
          {(["decision", "finish"] as const).map((kind) => {
            const due = kind === "decision" ? r.decisionDueAt : r.finishDueAt;
            return (
              due && (
                <p key={kind}>
                  {t(`tasks.sla.${kind}`)}: {new Date(due).toLocaleString()}
                  {r.breaches.includes(kind) && (
                    <strong> · {t("tasks.sla.missed")}</strong>
                  )}
                </p>
              )
            );
          })}
        </div>
      ),
    },
    {
      key: "decide",
      title: "",
      ...plain,
      getValue: () => "",
      render: (r) =>
        projectId && r.status === "new" ? (
          <RequestDecision id={r.id} title={r.title} onDone={() => void load()} />
        ) : null,
    },
  ];

  return (
    <AdvancedDataTable<TaskRequest>
      data={data.rows}
      columns={columns}
      rowKey={(r) => r.id}
      emptyMessage={t("tasks.requests.none")}
      enableToolbar={false}
      pagination={{
        page,
        pageSize,
        total: data.total,
        onPageChange: setPage,
        onPageSizeChange: (size) => {
          setPageSize(size);
          setPage(0);
        },
      }}
    />
  );
}
