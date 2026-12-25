import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CalendarPlus, LogIn } from "lucide-react";
import {
  AdvancedDataTable,
  Button,
  ConfirmDialog,
} from "@boilerplate/ui-common";
import { deleteVisitor, saveVisitor } from "../api";
import type { Visitor, VisitorInput } from "../api";
import { useVisitorTable } from "../components/useVisitorTable";
import { VisitorFormModal } from "../components/VisitorFormModal";
import { VisitorToolbar } from "../components/VisitorToolbar";
import type { FormMode } from "../components/visitor-form";
import { useVisitorsData } from "../hooks/useVisitorsData";

type Form = { mode: FormMode; visitor: Visitor | null };

export function VisitorPage() {
  const { t } = useTranslation();
  const { table, list, summary, status, setStatus, run } = useVisitorsData();
  const [form, setForm] = useState<Form | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Visitor | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(input: VisitorInput) {
    setBusy(true);
    const id = form?.visitor?.id ?? null;
    const ok = await run(() => saveVisitor(id, input), t("visitors.saved"));
    setBusy(false);
    if (ok) setForm(null);
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setBusy(true);
    const id = pendingDelete.id;
    const ok = await run(() => deleteVisitor(id), t("visitors.deleted"));
    setBusy(false);
    if (ok) setPendingDelete(null);
  }

  const columns = useVisitorTable({
    run,
    onEdit: (visitor) =>
      setForm({
        mode: visitor.status === "expected" ? "expected" : "walkIn",
        visitor,
      }),
    onDelete: setPendingDelete,
  });

  return (
    <section
      className="boilerplate-view-container employee-grid-view"
      aria-label={t("visitors.title")}
    >
      <div className="ui-page-body">
        <VisitorToolbar
          summary={summary}
          status={status}
          onStatusChange={setStatus}
        />
        <AdvancedDataTable<Visitor>
          data={list.data?.rows ?? []}
          columns={columns}
          rowKey={(row) => row.id}
          isLoading={list.data === null && list.loading}
          emptyMessage={t("visitors.empty")}
          searchPlaceholder={t("visitors.search")}
          toolbarActions={
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setForm({ mode: "expected", visitor: null })}
              >
                <CalendarPlus size={14} aria-hidden="true" />
                {t("visitors.preRegister")}
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => setForm({ mode: "walkIn", visitor: null })}
              >
                <LogIn size={14} aria-hidden="true" />
                {t("visitors.walkIn")}
              </Button>
            </>
          }
          searchValue={table.search}
          onSearchChange={table.setSearch}
          sort={table.sort}
          onSortChange={table.onSortChange}
          pagination={{
            page: table.page,
            pageSize: table.pageSize,
            total: list.data?.total ?? 0,
            onPageChange: table.setPage,
            onPageSizeChange: table.setPageSize,
          }}
        />
      </div>

      {form && (
        <VisitorFormModal
          mode={form.mode}
          visitor={form.visitor}
          isSubmitting={busy}
          onClose={() => setForm(null)}
          onSubmit={(input) => void submit(input)}
        />
      )}

      <ConfirmDialog
        isOpen={pendingDelete !== null}
        title={t("visitors.delete")}
        message={t("visitors.deleteMessage")}
        confirmLabel={t("visitors.delete")}
        cancelLabel={t("visitors.cancel")}
        danger
        isConfirming={busy}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setPendingDelete(null)}
      />
    </section>
  );
}
