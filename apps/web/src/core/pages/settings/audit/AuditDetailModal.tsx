import { useTranslation } from "react-i18next";
import { Button, Modal } from "@boilerplate/ui-common";
import type { AuditEntry } from "./auditApi";

/** One entry in full: who, what, to which record, from where, and its place in the chain. */
export function AuditDetailModal({
  entry,
  onClose,
}: {
  entry: AuditEntry;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const rows: Array<[string, string]> = [
    [
      t("tenantSettings.audit.time"),
      new Date(entry.createdAt).toLocaleString(),
    ],
    [t("tenantSettings.audit.user"), entry.userEmail ?? ""],
    [t("tenantSettings.audit.action"), entry.action],
    [t("tenantSettings.audit.entity"), entry.entity ?? ""],
    [t("tenantSettings.audit.entityId"), entry.entityId ?? ""],
    [t("tenantSettings.audit.outcome"), entry.outcome],
    [t("tenantSettings.audit.number"), String(entry.seq)],
    [t("tenantSettings.audit.hash"), entry.hash ?? ""],
  ];
  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t("tenantSettings.audit.detail")}
      maxWidth="42rem"
      footer={
        <Button variant="ghost" onClick={onClose}>
          {t("tenantSettings.audit.close")}
        </Button>
      }
    >
      <dl className="grid grid-cols-[10rem_1fr] gap-x-3 gap-y-1 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="font-semibold">{k}</dt>
            <dd className="break-all">{v}</dd>
          </div>
        ))}
      </dl>
      <pre className="mt-4 max-h-64 overflow-auto text-xs">
        {JSON.stringify(entry.metadata ?? {}, null, 2)}
      </pre>
    </Modal>
  );
}
