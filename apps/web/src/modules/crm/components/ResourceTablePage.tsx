import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  ResourceTableShell,
  RowActions,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import type { CsvResource, EntityType } from "../api";
import { CrmCsvActions } from "./CrmCsvActions";
import { useCrmTable } from "../hooks/useCrmTable";
import { EntityActivityDrawer } from "./EntityActivityDrawer";
import { ResourceFormModal, type FieldSpec } from "./ResourceFormModal";

type Api<T extends { id: string }> = Parameters<typeof useCrmTable<T>>[0];

type ColumnContext = {
  update: (id: string, patch: Record<string, unknown>) => Promise<boolean>;
};

type Props<T extends { id: string }> = {
  /** i18n namespace under `crm.`, e.g. `leads`. */
  name: string;
  api: Api<T>;
  entityType: EntityType;
  fields: FieldSpec[];
  columns:
    | Array<AdvancedTableColumn<T>>
    | ((ctx: ColumnContext) => Array<AdvancedTableColumn<T>>);
  rowActions?: (row: T) => ReactNode;
  csv?: CsvResource;
  canCreate?: boolean;
};

/** The standard CRM list page: wraps ResourceTableShell with CRM modal, delete confirm, and activity drawer. */
export function ResourceTablePage<T extends { id: string }>({
  name,
  api,
  entityType,
  fields,
  columns,
  rowActions,
  csv,
  canCreate = true,
}: Props<T>) {
  const { t } = useTranslation();
  const data = useCrmTable<T>(api);
  const [editing, setEditing] = useState<T | null>(null);
  const [isOpen, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<T | null>(null);
  const [activityFor, setActivityFor] = useState<T | null>(null);

  const resolvedColumns =
    typeof columns === "function"
      ? columns({ update: (id, patch) => data.save(id, patch) })
      : columns;

  const actionColumn: AdvancedTableColumn<T> = {
    key: "actions",
    title: "",
    isAction: true,
    render: (row) => (
      <RowActions
        extra={rowActions?.(row)}
        notesLabel={t("crm.notes")}
        editLabel={t("crm.edit")}
        deleteLabel={t("crm.delete")}
        onNotes={() => setActivityFor(row)}
        onEdit={() => {
          setEditing(row);
          setOpen(true);
        }}
        onDelete={() => setPendingDelete(row)}
      />
    ),
  };

  return (
    <ResourceTableShell<T>
      title={t(`crm.${name}.title`)}
      total={data.total}
      rows={data.rows}
      columns={[...resolvedColumns, actionColumn]}
      createLabel={t(`crm.${name}.create`)}
      onCreateClick={
        canCreate
          ? () => {
              setEditing(null);
              setOpen(true);
            }
          : undefined
      }
      emptyMessage={t(`crm.${name}.empty`)}
      toolbarActions={
        csv ? (
          <CrmCsvActions
            resource={csv}
            query={data.table.query}
            onImported={() => void data.reload()}
          />
        ) : undefined
      }
      searchPlaceholder={t("crm.search")}
      searchValue={data.table.search}
      onSearchChange={data.table.setSearch}
      columnFilters={data.table.columnFilters}
      onColumnFilterChange={data.table.onColumnFilterChange}
      dynamicFilters={data.table.dynamicFilters}
      onDynamicFiltersChange={data.table.onDynamicFiltersChange}
      sort={data.table.sort}
      onSortChange={data.table.onSortChange}
      page={data.table.page}
      pageSize={data.table.pageSize}
      onPageChange={data.table.setPage}
      onPageSizeChange={data.table.setPageSize}
      pendingDelete={pendingDelete}
      deleteTitle={t("crm.deleteTitle")}
      deleteMessage={t("crm.deleteMessage")}
      onCancelDelete={() => setPendingDelete(null)}
      onConfirmDelete={async () => {
        if (pendingDelete && (await data.remove(pendingDelete.id))) {
          setPendingDelete(null);
        }
      }}
      modalSlot={
        <ResourceFormModal
          isOpen={isOpen}
          titleKey={editing ? `crm.${name}.edit` : `crm.${name}.create`}
          fields={fields}
          initial={editing as Record<string, string | null> | null}
          isSubmitting={saving}
          onClose={() => setOpen(false)}
          onSubmit={async (values) => {
            setSaving(true);
            const ok = await data.save(editing?.id ?? null, values);
            setSaving(false);
            if (ok) setOpen(false);
          }}
        />
      }
      drawerSlot={
        <EntityActivityDrawer
          entityType={entityType}
          entityId={activityFor?.id ?? null}
          onClose={() => setActivityFor(null)}
        />
      }
    />
  );
}
