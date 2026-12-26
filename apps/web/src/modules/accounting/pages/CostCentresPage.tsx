import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import { AdvancedDataTable, Button, useToast } from "@boilerplate/ui-common";
import {
  createCostCentre,
  deleteCostCentre,
  listCostCentres,
  updateCostCentre,
  type CostCentre,
  type CostCentreInput,
} from "../api/costCentres";
import { CostCentreCsvActions } from "../components/costCentres/CostCentreCsvActions";
import { CostCentreFormModal } from "../components/costCentres/CostCentreFormModal";
import { CostCentreNaturesCard } from "../components/costCentres/CostCentreNaturesCard";
import { costCentreColumns } from "../components/costCentres/costCentreColumns";
import { useCostCentres } from "../components/costCentres/useCostCentres";
import { usePagedList } from "../components/receivables/usePagedList";
import { useCanConfigure } from "../hooks";
import { CostTemplatesCard } from "../components/costCentres/CostTemplatesCard";

const NO_FILTERS = {} as const;

/** Cost centres: an optional tree used to split income and expense lines. */
export function CostCentresPage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const canConfigure = useCanConfigure();
  const [form, setForm] = useState<{ centre: CostCentre | null } | null>(null);
  const { centres } = useCostCentres();
  const { table, data, loading, reload } = usePagedList(
    listCostCentres,
    NO_FILTERS,
    t("accounting.loadFailed"),
  );

  async function run(work: () => Promise<unknown>): Promise<boolean> {
    try {
      await work();
      showToast(t("accounting.costCentres.saved"), "success");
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
  const save = (centre: CostCentre | null) => (input: CostCentreInput) =>
    run(() =>
      centre ? updateCostCentre(centre.id, input) : createCostCentre(input),
    );
  const all = data ? [...centres, ...data.rows] : centres;
  const unique = [...new Map(all.map((c) => [c.id, c])).values()];

  return (
    <div className="flex flex-col gap-4">
      <CostCentreNaturesCard canEdit={canConfigure} />
      <section
        className="boilerplate-view-container"
        aria-label={t("accounting.costCentres.title")}
      >
        <div className="ui-page-body">
          <AdvancedDataTable<CostCentre>
            data={data?.rows ?? []}
            columns={costCentreColumns(
              t,
              unique,
              canConfigure ? (c) => setForm({ centre: c }) : undefined,
              canConfigure
                ? (c) => void run(() => deleteCostCentre(c.id))
                : undefined,
            )}
            rowKey={(c) => c.id}
            isLoading={loading}
            emptyMessage={t("accounting.costCentres.empty")}
            toolbarActions={
              <>
                <CostCentreCsvActions
                  canImport={canConfigure}
                  onImported={() => void reload()}
                />
                {canConfigure && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setForm({ centre: null })}
                  >
                    <Plus size={14} aria-hidden="true" />
                    {t("accounting.costCentres.new")}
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
        {form && (
          <CostCentreFormModal
            centre={form.centre}
            all={unique}
            onClose={() => setForm(null)}
            onSave={save(form.centre)}
          />
        )}
      </section>
      <CostTemplatesCard canEdit={canConfigure} />
    </div>
  );
}
