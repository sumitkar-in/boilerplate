import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import {
  AdvancedDataTable,
  Button,
  ConfirmDialog,
  SchemaFormModal,
  useAccess,
  useAsyncData,
  useServerTable,
  type AdvancedTableColumn,
  type SchemaFieldSpec,
} from "@boilerplate/ui-common";
import type { Resource } from "../api/masters";
import { InventoryCsv } from "./InventoryCsv";
import { actionColumn, statusColumn } from "./masterColumns";
import { useMasterActions } from "./useMasterActions";

export type MasterSpec<T extends { id: string; isActive: boolean }> = {
  /** Translation prefix: `<key>.title`, `.new`, `.edit`, `.empty`. */
  i18n: string;
  resource: Resource<T>;
  columns: AdvancedTableColumn<T>[];
  fields: (row: T | null) => SchemaFieldSpec[];
  initial: (row: T | null) => Record<string, string>;
  toBody: (values: Record<string, unknown>) => object;
  /** Set where the list can be exported and imported as CSV. */
  csv?: "categories" | "items";
};

/** A server-searched list of one master with add, edit and delete. Rows in use are deactivated instead. */
export function MasterPage<T extends { id: string; isActive: boolean }>({
  spec,
}: {
  spec: MasterSpec<T>;
}) {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const table = useServerTable();
  const load = useCallback(
    () => spec.resource.list(table.query),
    [spec.resource, table.query],
  );
  const { data, loading, reload } = useAsyncData(
    load,
    t("inventory.loadFailed"),
  );
  const run = useMasterActions(reload);
  const [form, setForm] = useState<{ row: T | null } | null>(null);
  const [saving, setSaving] = useState(false);
  const [doomed, setDoomed] = useState<T | null>(null);

  async function save(row: T | null, values: Record<string, unknown>) {
    setSaving(true);
    const body = spec.toBody(values);
    const ok = await run(
      () =>
        row ? spec.resource.update(row.id, body) : spec.resource.create(body),
      t("inventory.saved"),
    );
    setSaving(false);
    if (ok) setForm(null);
  }
  async function remove(row: T) {
    await run(() => spec.resource.remove(row.id), t("inventory.deleted"));
    setDoomed(null);
  }

  return (
    <section
      className="boilerplate-view-container"
      aria-label={t(`${spec.i18n}.title`)}
    >
      <div className="ui-page-body">
        <AdvancedDataTable<T>
          data={data?.rows ?? []}
          columns={[
            ...spec.columns,
            statusColumn<T>(t),
            ...(canConfigure
              ? [actionColumn<T>(t, (row) => setForm({ row }), setDoomed)]
              : []),
          ]}
          rowKey={(r) => r.id}
          isLoading={loading}
          emptyMessage={t(`${spec.i18n}.empty`)}
          searchPlaceholder={t("inventory.search")}
          searchValue={table.search}
          onSearchChange={table.setSearch}
          toolbarActions={
            <>
              {spec.csv && (
                <InventoryCsv
                  exports={spec.csv}
                  imports={spec.csv}
                  onImported={() => void reload()}
                />
              )}
              {canConfigure && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setForm({ row: null })}
                >
                  <Plus size={14} aria-hidden="true" />
                  {t(`${spec.i18n}.new`)}
                </Button>
              )}
            </>
          }
          pagination={{
            page: table.page,
            pageSize: table.pageSize,
            total: data?.total ?? 0,
            onPageChange: table.setPage,
            onPageSizeChange: table.setPageSize,
          }}
        />
      </div>
      {doomed && (
        <ConfirmDialog
          isOpen
          danger
          title={t("inventory.delete")}
          message={t("inventory.deleteConfirm")}
          confirmLabel={t("inventory.delete")}
          cancelLabel={t("inventory.cancel")}
          onConfirm={() => void remove(doomed)}
          onCancel={() => setDoomed(null)}
        />
      )}
      {form && (
        <SchemaFormModal
          isOpen
          title={t(`${spec.i18n}.${form.row ? "edit" : "new"}`)}
          fields={spec.fields(form.row)}
          initial={spec.initial(form.row)}
          isSubmitting={saving}
          cancelLabel={t("inventory.cancel")}
          saveLabel={t("inventory.save")}
          onClose={() => setForm(null)}
          onSubmit={(values) => void save(form.row, values)}
        />
      )}
    </section>
  );
}
