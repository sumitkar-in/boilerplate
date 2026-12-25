import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  Button,
  useAccess,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import {
  listDeclarations,
  reopenDeclaration,
  type DeclarationRow,
} from "../api/self";
import { getSettings } from "../api/payroll";
import { col, drawn } from "../components/col";
import { ProofsModal } from "../components/ProofsModal";
import { VerifyModal } from "../components/VerifyModal";

/** The year the current tax year started in. */
async function currentDeclarations() {
  const { fyStartMonth } = await getSettings();
  const now = new Date();
  const year = now.getFullYear() - (now.getMonth() + 1 < fyStartMonth ? 1 : 0);
  return listDeclarations(year);
}

export function DeclarationsPage() {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const { showToast } = useToast();
  const failed = t("payroll.loadFailed");
  const { data, reload } = useAsyncData(currentDeclarations, failed);
  const [open, setOpen] = useState<DeclarationRow | null>(null);

  const [proofsOf, setProofsOf] = useState<DeclarationRow | null>(null);

  async function reopen(id: string) {
    try {
      await reopenDeclaration(id);
      await reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  }

  const columns = [
    col<DeclarationRow>(
      "employee",
      t("payroll.adjustments.employee"),
      (r) => r.employeeName,
    ),
    col<DeclarationRow>("regime", t("payroll.settings.tdsRegime"), (r) =>
      r.regime ? r.regime : t("payroll.pay.useDefault"),
    ),
    col<DeclarationRow>("status", t("payroll.status"), (r) =>
      t(`payroll.self.statuses.${r.status}`),
    ),
    drawn<DeclarationRow>("action", t("payroll.self.decision"), (r) =>
      !canConfigure || r.status === "draft" ? null : (
        <Button
          size="sm"
          onClick={() =>
            r.status === "verified" ? void reopen(r.id) : setOpen(r)
          }
        >
          {t(`payroll.self.${r.status === "verified" ? "reopen" : "verify"}`)}
        </Button>
      ),
    ),
    drawn<DeclarationRow>("proofs", t("payroll.self.proofs"), (r) =>
      canConfigure ? (
        <Button size="sm" onClick={() => setProofsOf(r)}>
          {t("payroll.open")}
        </Button>
      ) : null,
    ),
  ];
  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("payroll.tabs.declarations")}
    >
      <div className="ui-page-body">
        <AdvancedDataTable<DeclarationRow>
          data={data ?? []}
          columns={columns}
          rowKey={(r) => r.id}
          emptyMessage={t("payroll.self.noDeclarations")}
        />
      </div>
      {proofsOf && (
        <ProofsModal row={proofsOf} onClose={() => setProofsOf(null)} />
      )}
      {open && (
        <VerifyModal
          row={open}
          onClose={() => setOpen(null)}
          onDone={() => void reload()}
        />
      )}
    </section>
  );
}
