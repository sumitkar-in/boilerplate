import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  Button,
  ErrorState,
  useAccess,
} from "@boilerplate/ui-common";
import { listEntries, type Entry, type EntryKind } from "../api/entries";
import { DraftDetail } from "../components/drafts/DraftDetail";
import { EntryDialog } from "../components/entries/EntryDialog";
import { entryColumns } from "../components/entries/entryColumns";
import { usePagedList } from "../components/receivables/usePagedList";

const NO_FILTERS = {};

/** Expense or income entries: saved as drafts, posted or approved from the entry's own window. */
export function EntriesPage({ kind }: { kind: EntryKind }) {
  const { t } = useTranslation();
  const { canWrite } = useAccess();
  const [open, setOpen] = useState<string>();
  const [form, setForm] = useState<{ entry: Entry | null }>();
  const list = useCallback(
    (q: { limit: number; offset: number }) => listEntries(kind, q),
    [kind],
  );
  const { table, data, loading, error, reload } = usePagedList(
    list,
    NO_FILTERS,
    t("accounting.loadFailed"),
  );
  const columns = entryColumns(
    t,
    setOpen,
    canWrite ? (entry) => setForm({ entry }) : undefined,
  );
  return (
    <section
      className="boilerplate-view-container"
      aria-label={t(`accounting.entries.${kind}.title`)}
    >
      <div className="ui-page-body">
        {error && <ErrorState title={error} onRetry={() => void reload()} />}
        {canWrite && (
          <div className="flex justify-end px-4 py-2">
            <Button variant="primary" onClick={() => setForm({ entry: null })}>
              {t(`accounting.entries.${kind}.new`)}
            </Button>
          </div>
        )}
        <AdvancedDataTable<Entry>
          data={data?.rows ?? []}
          columns={columns}
          rowKey={(r) => r.id}
          isLoading={loading}
          emptyMessage={t(`accounting.entries.${kind}.empty`)}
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
      {form && (
        <EntryDialog
          kind={kind}
          entry={form.entry}
          onClose={() => setForm(undefined)}
          onSaved={() => void reload()}
        />
      )}
      {open && (
        <DraftDetail
          key={open}
          id={open}
          onClose={() => setOpen(undefined)}
          onChanged={() => void reload()}
        />
      )}
    </section>
  );
}
