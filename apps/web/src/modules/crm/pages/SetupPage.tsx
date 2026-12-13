import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { StatusPill } from "@boilerplate/ui-common";
import { pipelinesApi, stagesApi, type Pipeline, type Stage } from "../api";
import type { FieldSpec } from "../components/ResourceFormModal";
import { ResourceTablePage } from "../components/ResourceTablePage";

/** Pipelines and their stages: the structure the deal board renders. */
export function SetupPage() {
  const { t } = useTranslation();
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  useEffect(() => {
    void pipelinesApi
      .list({ limit: 100 })
      .then((r) => setPipelines(r.rows))
      .catch(() => setPipelines([]));
  }, []);
  const names = new Map(pipelines.map((p) => [p.id, p.name]));

  const pipelineFields: FieldSpec[] = [
    { key: "name", labelKey: "crm.field.name", required: true },
    { key: "isDefault", labelKey: "crm.field.isDefault", type: "checkbox" },
  ];
  const stageFields: FieldSpec[] = [
    {
      key: "pipelineId",
      labelKey: "crm.field.pipeline",
      type: "select",
      required: true,
      options: pipelines.map((p) => ({ value: p.id, label: p.name })),
    },
    { key: "name", labelKey: "crm.field.name", required: true },
    { key: "position", labelKey: "crm.field.position", type: "number" },
    { key: "probability", labelKey: "crm.field.probability", type: "number" },
    { key: "isWon", labelKey: "crm.field.isWon", type: "checkbox" },
    { key: "isLost", labelKey: "crm.field.isLost", type: "checkbox" },
  ];

  return (
    <div className="flex flex-col gap-4">
      <ResourceTablePage<Pipeline>
        name="pipelines"
        api={pipelinesApi}
        entityType="deal"
        fields={pipelineFields}
        columns={[
          {
            key: "name",
            title: t("crm.field.name"),
            sortable: true,
            getValue: (r) => r.name,
          },
          {
            key: "isDefault",
            title: t("crm.field.isDefault"),
            getValue: (r) => String(r.isDefault),
            render: (r) =>
              r.isDefault ? (
                <StatusPill
                  label={t("crm.field.isDefault")}
                  tone="info"
                  dot={false}
                />
              ) : null,
          },
        ]}
      />
      <ResourceTablePage<Stage>
        name="stages"
        api={stagesApi}
        entityType="deal"
        fields={stageFields}
        columns={[
          {
            key: "name",
            title: t("crm.field.name"),
            sortable: true,
            getValue: (r) => r.name,
          },
          {
            key: "pipelineId",
            title: t("crm.field.pipeline"),
            getValue: (r) => names.get(r.pipelineId) ?? "",
          },
          {
            key: "position",
            title: t("crm.field.position"),
            sortable: true,
            getValue: (r) => String(r.position),
          },
          {
            key: "probability",
            title: t("crm.field.probability"),
            getValue: (r) => `${r.probability}%`,
          },
        ]}
      />
    </div>
  );
}
