import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import {
  AdvancedDataTable,
  Button,
  useAccess,
  useAsyncData,
  useServerTable,
  useToast,
} from "@boilerplate/ui-common";
import {
  createTaxCode,
  getTaxSettings,
  installTaxPreset,
  listTaxCodes,
  updateTaxCode,
  type TaxCode,
  type TaxCodeInput,
} from "../api/tax";
import { TaxCodeFormModal } from "../components/tax/TaxCodeFormModal";
import { taxCodeColumns } from "../components/tax/taxCodeColumns";
import { TaxRatesModal } from "../components/tax/TaxRatesModal";
import { TaxSetupPanel } from "../components/tax/TaxSetupPanel";
import { ExportButtons } from "../components/ExportButtons";

/** Tax codes with their dated rates, like the other lists; settings and ledgers sit in a collapsed panel. */
export function TaxPage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { canConfigure } = useAccess();
  const table = useServerTable();
  const { query } = table;
  const codes = useAsyncData(
    useCallback(() => listTaxCodes(query), [query]),
    t("accounting.loadFailed"),
  );
  const settings = useAsyncData(getTaxSettings, t("accounting.loadFailed"));
  const [form, setForm] = useState<{ code: TaxCode | null } | null>(null);
  const [ratesOf, setRatesOf] = useState<TaxCode | null>(null);

  async function run(action: () => Promise<unknown>, okKey: string) {
    try {
      await action();
      showToast(t(okKey), "success");
      await codes.reload();
      void settings.reload();
      return true;
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.tax.failed"),
        "error",
      );
      return false;
    }
  }
  const save = (input: TaxCodeInput) =>
    run(
      () =>
        form?.code ? updateTaxCode(form.code.id, input) : createTaxCode(input),
      "accounting.tax.saved",
    );

  return (
    <div className="flex flex-col gap-4">
      <TaxSetupPanel
        settings={settings.data}
        canConfigure={canConfigure}
        onSaved={() => void settings.reload()}
      />
      <section
        className="boilerplate-view-container"
        aria-label={t("accounting.tabs.tax")}
      >
        <div className="ui-page-body flex flex-col gap-3">
          {canConfigure && codes.data?.total === 0 && (
            <div className="px-4 pt-3">
              <Button
                variant="secondary"
                onClick={() =>
                  void run(installTaxPreset, "accounting.tax.installed")
                }
              >
                {t("accounting.tax.install")}
              </Button>
            </div>
          )}
          <div className="px-4">
            <ExportButtons
              resource="tax-codes"
              query={{ search: table.query.search }}
            />
          </div>
          <AdvancedDataTable<TaxCode>
            data={codes.data?.rows ?? []}
            columns={taxCodeColumns(t, {
              onEdit: canConfigure ? (code) => setForm({ code }) : undefined,
              onRates: setRatesOf,
            })}
            rowKey={(r) => r.id}
            isLoading={codes.loading}
            emptyMessage={t("accounting.tax.empty")}
            searchPlaceholder={t("accounting.tax.search")}
            toolbarActions={
              canConfigure ? (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setForm({ code: null })}
                >
                  <Plus size={14} aria-hidden="true" />
                  {t("accounting.tax.createCode")}
                </Button>
              ) : undefined
            }
            searchValue={table.search}
            onSearchChange={table.setSearch}
            sort={table.sort}
            onSortChange={table.onSortChange}
            pagination={{
              page: table.page,
              pageSize: table.pageSize,
              total: codes.data?.total ?? 0,
              onPageChange: table.setPage,
              onPageSizeChange: table.setPageSize,
            }}
          />
        </div>
      </section>
      {form && (
        <TaxCodeFormModal
          key={form.code?.id ?? "new"}
          code={form.code}
          onClose={() => setForm(null)}
          onSave={save}
        />
      )}
      {ratesOf && (
        <TaxRatesModal
          code={ratesOf}
          canConfigure={canConfigure}
          onClose={() => setRatesOf(null)}
        />
      )}
    </div>
  );
}
