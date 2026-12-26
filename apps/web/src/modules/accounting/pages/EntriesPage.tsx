import { EntrySummary } from "../components/entries/EntrySummary";
import { useCallback, useMemo, useState } from "react";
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
import { TextInput } from "../components/tds/TextInput";

/** Expense or income entries: saved as drafts, posted or approved from the entry's own window. */
export function EntriesPage({ kind }: { kind: EntryKind }) {
  const { t } = useTranslation();
  const { canWrite } = useAccess();
  const [open, setOpen] = useState<string>();
  const [form, setForm] = useState<{ entry: Entry | null }>();
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const filters = useMemo(
    () => ({
      search: search.trim() || undefined,
      from: from || undefined,
      to: to || undefined,
    }),
    [search, from, to],
  );
  const list = useCallback(
    (q: Parameters<typeof listEntries>[1]) => listEntries(kind, q),
    [kind],
  );
  const { table, data, loading, error, reload } = usePagedList(
    list,
    filters,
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
        <div className="flex flex-wrap items-end gap-3 px-4 py-2 text-sm">
          {(
            [
              ["search", "text", search, setSearch],
              ["from", "date", from, setFrom],
              ["to", "date", to, setTo],
            ] as const
          ).map(([key, type, value, set]) => (
            <TextInput
              key={key}
              type={type}
              label={t(`accounting.entries.filters.${key}`)}
              value={value}
              onChange={(v) => {
                set(v);
                table.setPage(0);
              }}
            />
          ))}
        </div>
        <EntrySummary kind={kind} from={from} to={to} />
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
