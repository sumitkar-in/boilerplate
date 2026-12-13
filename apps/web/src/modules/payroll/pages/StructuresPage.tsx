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

/** A structure is a named set of components. Its components are typed as a comma separated list of codes. */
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
      const wanted = String(v.components ?? "")
        .split(",")
        .map((c) => c.trim().toLowerCase())
        .filter(Boolean);
      const ids = wanted.map(
        (w) => (comps ?? []).find((c) => c.code.toLowerCase() === w)?.id,
      );
      if (ids.includes(undefined))
        throw new Error(t("payroll.structures.unknown"));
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
            {
              key: "components",
              label: t("payroll.structures.components"),
              placeholder: "BASIC, HRA, PF_EE",
              colSpan: 2,
            },
          ]}
          onClose={() => setOpen(false)}
          onSubmit={(v) => void submit(v)}
        />
      )}
    </section>
  );
}
