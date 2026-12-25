import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import {
  AdvancedDataTable,
  Button,
  useToast,
  useAccess,
  useAsyncData,
} from "@boilerplate/ui-common";
import {
  installComponents,
  listComponents,
  type PayComponent,
} from "../api/payroll";
import { col } from "../components/col";
import { ComponentFormModal } from "../components/ComponentFormModal";

export function ComponentsPage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { canConfigure } = useAccess();
  const { data, reload } = useAsyncData(
    listComponents,
    t("payroll.loadFailed"),
  );
  const [form, setForm] = useState<{ row: PayComponent | null } | null>(null);
  const how = (r: PayComponent) =>
    r.calc === "formula"
      ? (r.formula ?? "")
      : r.calc === "statutory"
        ? t(`payroll.statutory.${r.statutory}`)
        : t("payroll.calcs.fixed");
  const columns = [
    col<PayComponent>("code", t("payroll.code"), (r) => r.code),
    col<PayComponent>("name", t("payroll.name"), (r) => r.name),
    col<PayComponent>("kind", t("payroll.components.kind"), (r) =>
      t(`payroll.kinds.${r.kind}`),
    ),
    col<PayComponent>("how", t("payroll.components.how"), how),
    {
      key: "actions",
      title: "",
      filterable: false,
      sortable: false,
      getValue: () => "",
      render: (r: PayComponent) =>
        canConfigure ? (
          <Button size="sm" variant="ghost" onClick={() => setForm({ row: r })}>
            {t("payroll.edit")}
          </Button>
        ) : null,
    },
  ];
  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("payroll.components.title")}
    >
      <div className="ui-page-body">
        <AdvancedDataTable<PayComponent>
          data={data ?? []}
          columns={columns}
          rowKey={(r) => r.id}
          emptyMessage={t("payroll.components.empty")}
          toolbarActions={
            canConfigure ? (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    void installComponents()
                      .then(() => reload())
                      .catch((e: Error) => showToast(e.message, "error"))
                  }
                >
                  {t("payroll.components.addDefaults")}
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setForm({ row: null })}
                >
                  <Plus size={14} aria-hidden="true" />
                  {t("payroll.components.new")}
                </Button>
              </>
            ) : undefined
          }
        />
      </div>
      {form && (
        <ComponentFormModal
          row={form.row}
          onClose={() => setForm(null)}
          onDone={() => void reload()}
        />
      )}
    </section>
  );
}
