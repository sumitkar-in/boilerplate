import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Hash } from "lucide-react";
import { Button, EmptyState, useToast } from "@boilerplate/ui-common";
import { listSeries, listVoucherTypes, seedVoucherTypes } from "../api";
import { useCanConfigure, useLoad } from "../hooks";
import { VoucherTypesTable } from "../components/voucher/VoucherTypesTable";
import {
  VoucherFormHost,
  type VoucherForm,
} from "../components/voucher/VoucherFormHost";
import { ExportButtons } from "../components/ExportButtons";

const ALL = { limit: 200, sortBy: "code", sortDir: "asc" } as const;

/** Voucher types with their numbering series; installs the default set on an empty tenant. */
export function VoucherTypesPage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const canConfigure = useCanConfigure();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<VoucherForm | null>(null);
  const types = useLoad(useCallback(() => listVoucherTypes(ALL), []));
  const series = useLoad(useCallback(() => listSeries(ALL), []));

  async function install() {
    setBusy(true);
    try {
      await seedVoucherTypes();
      showToast(t("accounting.voucherTypes.installed"), "success");
      await Promise.all([types.reload(), series.reload()]);
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.loadFailed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
  }

  if (types.data && types.data.rows.length === 0) {
    return (
      <EmptyState
        className="card empty-state--spacious"
        icon={<Hash size={28} />}
        title={t("accounting.voucherTypes.emptyTitle")}
        description={t(
          canConfigure
            ? "accounting.voucherTypes.emptySubtitle"
            : "accounting.askAdmin",
        )}
        action={
          canConfigure ? (
            <Button
              variant="primary"
              disabled={busy}
              onClick={() => void install()}
            >
              {t("accounting.voucherTypes.install")}
            </Button>
          ) : undefined
        }
      />
    );
  }
  return (
    <section
      aria-label={t("accounting.voucherTypes.title")}
      className="flex flex-col gap-4"
    >
      {canConfigure && (
        <div className="flex gap-2">
          <Button
            variant="primary"
            onClick={() => setForm({ kind: "type", type: null })}
          >
            {t("accounting.voucherTypes.newType")}
          </Button>
          <Button
            variant="secondary"
            onClick={() => setForm({ kind: "series", series: null })}
          >
            {t("accounting.voucherTypes.newSeries")}
          </Button>
        </div>
      )}
      <ExportButtons resource="voucher-types" query={{}} />
      <VoucherTypesTable
        types={types.data?.rows ?? []}
        series={series.data?.rows ?? []}
        canConfigure={canConfigure}
        onEditType={(type) => setForm({ kind: "type", type })}
        onEditSeries={(row) => setForm({ kind: "series", series: row })}
      />
      {form && (
        <VoucherFormHost
          form={form}
          types={types.data?.rows ?? []}
          onClose={() => setForm(null)}
          onSaved={() => void Promise.all([types.reload(), series.reload()])}
        />
      )}
    </section>
  );
}
