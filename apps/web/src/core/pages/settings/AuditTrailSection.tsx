import { useCallback, useMemo, useState } from "react";
import { History, ShieldCheck, Download } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  Button,
  useAsyncData,
  useServerTable,
  useToast,
} from "@boilerplate/ui-common";
import { SettingsPanel } from "./SettingsSectionChrome";
import { AuditDetailModal } from "./audit/AuditDetailModal";
import { AuditFilters } from "./audit/AuditFilters";
import { auditColumns } from "./audit/auditColumns";
import {
  exportAudit,
  listAudit,
  verifyAudit,
  type AuditEntry,
  type AuditFilter,
} from "./audit/auditApi";

/** The tenant's audit trail: every write, who did it, to what, with the outcome; checkable and exportable. */
export function AuditTrailSection() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const table = useServerTable();
  const [filter, setFilter] = useState<AuditFilter>({});
  const [open, setOpen] = useState<AuditEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const { page, pageSize } = table;
  const load = useCallback(
    () => listAudit({ ...filter, limit: pageSize, offset: page * pageSize }),
    [filter, page, pageSize],
  );
  const { data, loading } = useAsyncData(
    load,
    t("tenantSettings.audit.loadFailed"),
  );

  const columns = useMemo(() => auditColumns(t, setOpen), [t]);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    try {
      await work();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("tenantSettings.audit.loadFailed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
  }
  const verify = () =>
    run(async () => {
      const r = await verifyAudit();
      showToast(
        r.valid
          ? t("tenantSettings.audit.verified", { count: r.checked })
          : t("tenantSettings.audit.broken", { seq: r.brokenAtSeq }),
        r.valid ? "success" : "error",
      );
    });

  return (
    <SettingsPanel
      title={t("tenantSettings.audit.title")}
      icon={<History size={20} />}
    >
      <AuditFilters
        value={filter}
        onChange={(next) => {
          setFilter(next);
          table.setPage(0);
        }}
      />
      <AdvancedDataTable<AuditEntry>
        data={data?.rows ?? []}
        columns={columns}
        rowKey={(r) => r.id}
        isLoading={loading}
        emptyMessage={t("tenantSettings.audit.empty")}
        toolbarActions={
          <>
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => void verify()}
            >
              <ShieldCheck size={14} aria-hidden="true" />
              {t("tenantSettings.audit.verify")}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => void run(() => exportAudit(filter))}
            >
              <Download size={14} aria-hidden="true" />
              {t("tenantSettings.audit.export")}
            </Button>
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
      {open && <AuditDetailModal entry={open} onClose={() => setOpen(null)} />}
    </SettingsPanel>
  );
}
