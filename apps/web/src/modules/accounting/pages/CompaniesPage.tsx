import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pencil, Plus, Power } from "lucide-react";
import {
  AdvancedDataTable,
  Button,
  useToast,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import {
  createCompany,
  listCompanyPage,
  updateCompany,
  type Company,
} from "../api/companies";
import { CompanyFormModal } from "../components/branches/CompanyFormModal";
import { usePagedList } from "../components/receivables/usePagedList";
import { useCanConfigure } from "../hooks";

const NO_FILTERS = {} as const;

/** Further companies run under this workspace. The main one is set up in the company profile. */
export function CompaniesPage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const canConfigure = useCanConfigure();
  const [form, setForm] = useState<{ company: Company | null } | null>(null);
  const { table, data, loading, reload } = usePagedList(
    listCompanyPage,
    NO_FILTERS,
    t("accounting.loadFailed"),
  );

  async function run(work: () => Promise<unknown>): Promise<boolean> {
    try {
      await work();
      showToast(t("accounting.companies.saved"), "success");
      await reload();
      return true;
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.loadFailed"),
        "error",
      );
      return false;
    }
  }

  const text = (
    key: "code" | "name" | "gstin" | "city",
  ): AdvancedTableColumn<Company> => ({
    key,
    title: t(`accounting.companies.${key}`),
    getValue: (c) => c[key] ?? "",
    sortable: false,
    filterable: false,
  });
  const columns = [text("code"), text("name"), text("gstin"), text("city")];
  const actions: AdvancedTableColumn<Company> = {
    key: "actions",
    title: "",
    getValue: () => "",
    sortable: false,
    filterable: false,
    render: (c) => (
      <div className="flex justify-end gap-1">
        <Button
          variant="outline"
          size="sm"
          aria-label={t("accounting.companies.edit")}
          onClick={() => setForm({ company: c })}
        >
          <Pencil size={14} aria-hidden="true" />
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            void run(() => updateCompany(c.id, { isActive: !c.isActive }))
          }
        >
          <Power size={14} aria-hidden="true" />
          {t(
            c.isActive
              ? "accounting.companies.deactivate"
              : "accounting.companies.activate",
          )}
        </Button>
      </div>
    ),
  };

  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("accounting.companies.title")}
    >
      <div className="ui-page-body">
        <AdvancedDataTable<Company>
          data={data?.rows ?? []}
          columns={canConfigure ? [...columns, actions] : columns}
          rowKey={(c) => c.id}
          isLoading={loading}
          emptyMessage={t("accounting.companies.empty")}
          toolbarActions={
            canConfigure ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setForm({ company: null })}
              >
                <Plus size={14} aria-hidden="true" />
                {t("accounting.companies.new")}
              </Button>
            ) : undefined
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
      {form && (
        <CompanyFormModal
          company={form.company}
          onClose={() => setForm(null)}
          onSave={(body) =>
            run(() =>
              form.company
                ? updateCompany(form.company.id, body)
                : createCompany(body),
            )
          }
        />
      )}
    </section>
  );
}
