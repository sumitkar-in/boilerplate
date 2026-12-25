import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Building2, Plus, Warehouse } from "lucide-react";
import { INVENTORY_FEATURE_KEY } from "@boilerplate/contracts";
import {
  AdvancedDataTable,
  Button,
  useTenant,
  useToast,
} from "@boilerplate/ui-common";
import { BranchWarehousesModal } from "../../inventory";
import {
  createBranch,
  listBranchPage,
  updateBranch,
  type Branch,
  type BranchInput,
} from "../api/branches";
import { BranchFormModal } from "../components/branches/BranchFormModal";
import { branchColumns } from "../components/branches/branchColumns";
import { usePagedList } from "../components/receivables/usePagedList";
import { useCanConfigure } from "../hooks";

const NO_FILTERS = {} as const;

/** The tenant's branches. A branch is deactivated, never deleted; the code is fixed once created. */
export function BranchesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const canConfigure = useCanConfigure();
  const { enabledFeatureKeys } = useTenant();
  const hasStock = enabledFeatureKeys.has(INVENTORY_FEATURE_KEY);
  const [stockOf, setStockOf] = useState<Branch | null>(null);
  const [form, setForm] = useState<{ branch: Branch | null } | null>(null);
  const { table, data, loading, reload } = usePagedList(
    listBranchPage,
    NO_FILTERS,
    t("accounting.loadFailed"),
  );

  async function run(work: () => Promise<unknown>): Promise<boolean> {
    try {
      await work();
      showToast(t("accounting.branches.saved"), "success");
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
  const save = (branch: Branch | null) => (input: BranchInput) =>
    run(() => (branch ? updateBranch(branch.id, input) : createBranch(input)));
  const toggle = (b: Branch) =>
    void run(() => updateBranch(b.id, { name: b.name, isActive: !b.isActive }));

  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("accounting.branches.title")}
    >
      <div className="ui-page-body">
        <AdvancedDataTable<Branch>
          data={data?.rows ?? []}
          columns={branchColumns(
            t,
            canConfigure ? (b) => setForm({ branch: b }) : undefined,
            canConfigure ? toggle : undefined,
            hasStock ? setStockOf : undefined,
          )}
          rowKey={(b) => b.id}
          isLoading={loading}
          emptyMessage={t("accounting.branches.empty")}
          toolbarActions={
            hasStock || canConfigure ? (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigate("/accounting/companies")}
                >
                  <Building2 size={14} aria-hidden="true" />
                  {t("accounting.companies.title")}
                </Button>
                {hasStock && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate("/inventory/warehouses")}
                  >
                    <Warehouse size={14} aria-hidden="true" />
                    {t("accounting.branches.warehouses")}
                  </Button>
                )}
                {canConfigure && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setForm({ branch: null })}
                  >
                    <Plus size={14} aria-hidden="true" />
                    {t("accounting.branches.new")}
                  </Button>
                )}
              </div>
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
        <BranchFormModal
          branch={form.branch}
          onClose={() => setForm(null)}
          onSave={save(form.branch)}
        />
      )}
      {stockOf && (
        <BranchWarehousesModal
          branchId={stockOf.id}
          branchName={stockOf.name}
          onClose={() => setStockOf(null)}
        />
      )}
    </section>
  );
}
