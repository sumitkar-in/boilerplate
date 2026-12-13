import { useTranslation } from "react-i18next";
import { UserCheck } from "lucide-react";
import {
  Button,
  EditableCell,
  LeadConvertDialog,
  StatusPill,
} from "@boilerplate/ui-common";
import { CRM_LEAD_STATUS_INPUT } from "@boilerplate/contracts";
import { leadsApi, type Lead } from "../api";
import { ResourceTablePage } from "../components/ResourceTablePage";
import type { FieldSpec } from "../components/ResourceFormModal";
import { useLeadConvert } from "../hooks/useLeadConvert";

const tone = (s: string) =>
  s === "converted"
    ? "success"
    : s === "lost"
      ? "danger"
      : s === "new"
        ? "info"
        : "warning";

export function LeadsPage() {
  const { t } = useTranslation();
  const convert = useLeadConvert(() =>
    window.dispatchEvent(new Event("crm:leads-changed")),
  );

  const statusOptions = CRM_LEAD_STATUS_INPUT.map((s) => ({
    value: s,
    label: t(`crm.leadStatus.${s}`),
  }));

  const fields: FieldSpec[] = [
    { key: "name", labelKey: "crm.field.name", required: true },
    { key: "email", labelKey: "crm.field.email", type: "email" },
    { key: "phone", labelKey: "crm.field.phone", type: "tel" },
    { key: "company", labelKey: "crm.field.company" },
    { key: "source", labelKey: "crm.field.source" },
    {
      key: "status",
      labelKey: "crm.field.status",
      type: "select",
      options: statusOptions,
    },
  ];

  return (
    <>
      <ResourceTablePage<Lead>
        name="leads"
        api={leadsApi}
        entityType="lead"
        csv="leads"
        fields={fields}
        columns={({ update }) => [
          {
            key: "name",
            title: t("crm.field.name"),
            sortable: true,
            getValue: (r) => r.name,
            render: (r) => (
              <EditableCell
                value={r.name}
                ariaLabel={t("crm.field.name")}
                onCommit={(next) =>
                  next ? update(r.id, { name: next }) : false
                }
                renderDisplay={(v) => <strong>{v}</strong>}
              />
            ),
          },
          {
            key: "company",
            title: t("crm.field.company"),
            sortable: true,
            getValue: (r) => r.company ?? "",
            render: (r) => (
              <EditableCell
                value={r.company ?? ""}
                ariaLabel={t("crm.field.company")}
                onCommit={(next) => update(r.id, { company: next || null })}
              />
            ),
          },
          {
            key: "email",
            title: t("crm.field.email"),
            getValue: (r) => r.email ?? "",
            render: (r) => (
              <EditableCell
                type="email"
                value={r.email ?? ""}
                ariaLabel={t("crm.field.email")}
                onCommit={(next) => update(r.id, { email: next || null })}
              />
            ),
          },
          {
            key: "source",
            title: t("crm.field.source"),
            sortable: true,
            getValue: (r) => r.source ?? "",
            render: (r) => (
              <EditableCell
                value={r.source ?? ""}
                ariaLabel={t("crm.field.source")}
                onCommit={(next) => update(r.id, { source: next || null })}
              />
            ),
          },
          {
            key: "status",
            title: t("crm.field.status"),
            sortable: true,
            getValue: (r) => r.status,
            render: (r) => (
              <EditableCell
                type="select"
                value={r.status}
                options={statusOptions}
                ariaLabel={t("crm.field.status")}
                disabled={r.status === "converted"}
                onCommit={(next) => update(r.id, { status: next })}
                renderDisplay={(v) => (
                  <StatusPill
                    label={t(`crm.leadStatus.${v}`)}
                    tone={tone(v)}
                    dot={false}
                  />
                )}
              />
            ),
          },
        ]}
        rowActions={(row) =>
          row.status === "converted" || row.status === "lost" ? null : (
            <Button
              size="sm"
              variant="ghost"
              aria-label={t("crm.leads.convert")}
              onClick={() => convert.open(row)}
            >
              <UserCheck size={14} />
            </Button>
          )
        }
      />
      <LeadConvertDialog
        key={convert.lead?.id ?? "none"}
        isOpen={!!convert.lead}
        leadName={convert.lead?.name ?? ""}
        defaultAccountName={convert.lead?.company ?? convert.lead?.name ?? ""}
        isSubmitting={convert.busy}
        onClose={convert.close}
        onConvert={(p) => void convert.convert(p)}
      />
    </>
  );
}
