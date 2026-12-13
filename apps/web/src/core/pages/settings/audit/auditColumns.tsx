import type { TFunction } from "i18next";
import {
  Button,
  StatusPill,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import type { AuditEntry } from "./auditApi";

const plain = { filterable: false, sortable: false } as const;

/** Columns of the audit trail table; the view button opens the entry. */
export function auditColumns(
  t: TFunction,
  onView: (entry: AuditEntry) => void,
): AdvancedTableColumn<AuditEntry>[] {
  return [
    {
      key: "time",
      title: t("tenantSettings.audit.time"),
      ...plain,
      getValue: (r) => r.createdAt,
      render: (r) => new Date(r.createdAt).toLocaleString(),
    },
    {
      key: "user",
      title: t("tenantSettings.audit.user"),
      ...plain,
      getValue: (r) => r.userEmail ?? "",
    },
    {
      key: "action",
      title: t("tenantSettings.audit.action"),
      ...plain,
      getValue: (r) => r.action,
    },
    {
      key: "entityId",
      title: t("tenantSettings.audit.entityId"),
      ...plain,
      getValue: (r) => r.entityId ?? "",
    },
    {
      key: "outcome",
      title: t("tenantSettings.audit.outcome"),
      ...plain,
      getValue: (r) => r.outcome,
      render: (r) => (
        <StatusPill
          label={t(`tenantSettings.audit.${r.outcome}`)}
          tone={r.outcome === "success" ? "success" : "danger"}
          dot={false}
        />
      ),
    },
    {
      key: "view",
      title: "",
      ...plain,
      getValue: () => "",
      render: (r) => (
        <Button size="sm" variant="ghost" onClick={() => onView(r)}>
          {t("tenantSettings.audit.view")}
        </Button>
      ),
    },
  ];
}
