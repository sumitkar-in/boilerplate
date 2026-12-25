import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import {
  AdvancedDataTable,
  Button,
  SchemaFormModal,
  useAccess,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import {
  createStructure,
  listComponents,
  listStructures,
  type PayStructure,
} from "../api/payroll";
import { col } from "../components/col";
import { StructureDefaults } from "../components/StructureDefaults";

/** A structure is a named set of components, picked from the active component list. */
export function StructuresPage() {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const { showToast } = useToast();
  const failed = t("payroll.loadFailed");
  const { data, reload } = useAsyncData(listStructures, failed);
  const { data: comps } = useAsyncData(listComponents, failed);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const codeOf = new Map((comps ?? []).map((c) => [c.id, c.code]));

  async function submit(v: Record<string, unknown>) {
    setSaving(true);
    try {
      const ids = (comps ?? [])
        .filter((c) => v[`c_${c.id}`] === true)
        .map((c) => c.id);
      if (!ids.length) throw new Error(t("payroll.structures.pick"));
      await createStructure({
        code: String(v.code).trim(),
        name: String(v.name).trim(),
        componentIds: ids,
      });
      showToast(t("payroll.saved"), "success");
      setOpen(false);
      void reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    } finally {
      setSaving(false);
    }
  }

  const columns = [
    col<PayStructure>("code", t("payroll.code"), (r) => r.code),
    col<PayStructure>("name", t("payroll.name"), (r) => r.name),
    col<PayStructure>("components", t("payroll.structures.components"), (r) =>
      r.componentIds.map((i) => codeOf.get(i) ?? "").join(", "),
    ),
  ];
  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("payroll.structures.title")}
    >
      <div className="ui-page-body">
        <AdvancedDataTable<PayStructure>
          data={data ?? []}
          columns={columns}
          rowKey={(r) => r.id}
          emptyMessage={t("payroll.structures.empty")}
          toolbarActions={
            canConfigure ? (
              <Button variant="primary" size="sm" onClick={() => setOpen(true)}>
                <Plus size={14} aria-hidden="true" />
                {t("payroll.structures.new")}
              </Button>
            ) : undefined
          }
        />
        <StructureDefaults
          structures={data ?? []}
          canConfigure={canConfigure}
        />
      </div>
      {open && (
        <SchemaFormModal
          isOpen
          title={t("payroll.structures.new")}
          cancelLabel={t("payroll.cancel")}
          saveLabel={t("payroll.save")}
          isSubmitting={saving}
          initial={{}}
          fields={[
            { key: "code", label: t("payroll.code"), required: true },
            { key: "name", label: t("payroll.name"), required: true },
            ...(comps ?? [])
              .filter((c) => c.isActive)
              .map((c) => ({
                key: `c_${c.id}`,
                label: `${c.code} · ${c.name}`,
                type: "checkbox" as const,
              })),
          ]}
          onClose={() => setOpen(false)}
          onSubmit={(v) => void submit(v)}
        />
      )}
    </section>
  );
}
