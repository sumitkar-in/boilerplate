import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  SchemaFormModal,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import {
  listDepartments,
  listGrades,
  listStructureDefaults,
  setStructureDefault,
  type PayStructure,
} from "../api/payroll";

/** Which structure the pay form starts from for a grade or a department. It changes nobody's pay. */
export function StructureDefaults({
  structures,
  canConfigure,
}: {
  structures: PayStructure[];
  canConfigure: boolean;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("payroll.loadFailed");
  const { data, reload } = useAsyncData(
    useCallback(
      () =>
        Promise.all([
          listStructureDefaults(),
          listGrades(),
          // Departments is its own feature; without it, grades can still be set.
          listDepartments().catch(() => ({ rows: [], total: 0 })),
        ]),
      [],
    ),
    failed,
  );
  const [open, setOpen] = useState(false);
  if (!data) return null;
  const [defaults, grades, departments] = data;
  const targets = [
    ...grades.rows.map((g) => ({ ...g, scope: "grade" as const })),
    ...departments.rows.map((d) => ({ ...d, scope: "department" as const })),
  ];
  const label = (scope: string, id: string) =>
    `${t(`payroll.defaults.${scope}`)}: ${targets.find((x) => x.id === id)?.name ?? ""}`;

  async function submit(v: Record<string, unknown>) {
    const [scope, scopeId] = String(v.target).split(":");
    try {
      await setStructureDefault({
        scope,
        scopeId,
        structureId: v.structureId,
        effectiveFrom: String(v.effectiveFrom).trim(),
      });
      setOpen(false);
      void reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  }

  return (
    <div className="mt-6">
      <h3>{t("payroll.defaults.title")}</h3>
      <ul>
        {defaults.map((d) => (
          <li key={d.id}>
            {label(d.scope, d.scopeId)} →{" "}
            {structures.find((s) => s.id === d.structureId)?.code} (
            {d.effectiveFrom})
          </li>
        ))}
      </ul>
      {canConfigure && (
        <Button size="sm" onClick={() => setOpen(true)}>
          {t("payroll.defaults.set")}
        </Button>
      )}
      {open && (
        <SchemaFormModal
          isOpen
          title={t("payroll.defaults.set")}
          cancelLabel={t("payroll.cancel")}
          saveLabel={t("payroll.save")}
          isSubmitting={false}
          initial={{}}
          fields={[
            {
              key: "target",
              label: t("payroll.defaults.target"),
              type: "select",
              required: true,
              options: targets.map((x) => ({
                value: `${x.scope}:${x.id}`,
                label: label(x.scope, x.id),
              })),
            },
            {
              key: "structureId",
              label: t("payroll.pay.structure"),
              type: "select",
              required: true,
              options: structures.map((s) => ({
                value: s.id,
                label: `${s.code} ${s.name}`,
              })),
            },
            {
              key: "effectiveFrom",
              label: t("payroll.pay.effectiveFrom"),
              required: true,
              placeholder: "YYYY-MM-DD",
            },
          ]}
          onClose={() => setOpen(false)}
          onSubmit={(v) => void submit(v)}
        />
      )}
    </div>
  );
}
