import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus, Trash2 } from "lucide-react";
import {
  AdvancedDataTable,
  Button,
  useAccess,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import {
  listPerquisites,
  removePerquisite,
  type Perquisite,
} from "../api/perquisites";
import { col, drawn } from "../components/col";
import { money } from "../components/money";
import { PerquisiteModal } from "../components/PerquisiteModal";

export function PerquisitesPage() {
  const { t, i18n } = useTranslation();
  const { canConfigure } = useAccess();
  const { showToast } = useToast();
  const failed = t("payroll.loadFailed");
  const { data, reload } = useAsyncData(listPerquisites, failed);
  const [open, setOpen] = useState(false);
  const remove = (id: string) =>
    removePerquisite(id)
      .then(reload)
      .catch((e: unknown) =>
        showToast(e instanceof Error ? e.message : failed, "error"),
      );
  const amount = (minor: string, r: Perquisite) =>
    money(minor, r.currency, i18n.language);

  const columns = [
    col<Perquisite>("month", t("payroll.runs.month"), (r) => r.month),
    col<Perquisite>(
      "employee",
      t("payroll.adjustments.employee"),
      (r) => r.employeeName,
    ),
    col<Perquisite>("kind", t("payroll.adjustments.kind"), (r) =>
      t(`payroll.perquisites.kinds.${r.kind}`),
    ),
    col<Perquisite>("value", t("payroll.perquisites.value"), (r) =>
      amount(r.valueMinor, r),
    ),
    col<Perquisite>("recovered", t("payroll.perquisites.recovered"), (r) =>
      amount(r.recoveredMinor, r),
    ),
    drawn<Perquisite>("remove", t("payroll.self.remove"), (r) =>
      canConfigure ? (
        <Button
          size="sm"
          aria-label={t("payroll.self.remove")}
          onClick={() => void remove(r.id)}
        >
          <Trash2 size={14} aria-hidden="true" />
        </Button>
      ) : null,
    ),
  ];
  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("payroll.tabs.perquisites")}
    >
      <div className="ui-page-body">
        <AdvancedDataTable<Perquisite>
          data={data ?? []}
          columns={columns}
          rowKey={(r) => r.id}
          emptyMessage={t("payroll.perquisites.empty")}
          toolbarActions={
            canConfigure ? (
              <Button variant="primary" size="sm" onClick={() => setOpen(true)}>
                <Plus size={14} aria-hidden="true" />
                {t("payroll.perquisites.add")}
              </Button>
            ) : undefined
          }
        />
      </div>
      {open && (
        <PerquisiteModal
          onClose={() => setOpen(false)}
          onDone={() => void reload()}
        />
      )}
    </section>
  );
}
