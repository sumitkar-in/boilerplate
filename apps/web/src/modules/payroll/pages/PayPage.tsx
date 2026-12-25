import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useAccess, useToast } from "@boilerplate/ui-common";
import { listPayees, prepareSettlement, type Payee } from "../api/payroll";
import { col } from "../components/col";
import { ListPage } from "../components/ListPage";
import { PayModal } from "../components/PayModal";

/** Employees on the books, each with a way to set or revise their pay. Revisions are appended, never edited. */
export function PayPage() {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const [edit, setEdit] = useState<Payee | null>(null);
  const { showToast } = useToast();

  async function settle(employeeId: string) {
    try {
      await prepareSettlement(employeeId);
      showToast(t("payroll.pay.settlementReady"), "success");
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("payroll.loadFailed"),
        "error",
      );
    }
  }

  const columns = useMemo(
    () => [
      col<Payee>("code", t("payroll.runs.code"), (r) => r.employeeCode),
      col<Payee>("name", t("payroll.name"), (r) => r.name),
    ],
    [t],
  );
  return (
    <>
      <ListPage<Payee>
        i18n="payroll.pay"
        load={listPayees}
        columns={columns}
        rowKey={(r) => r.employeeId}
        actions={(r) =>
          canConfigure ? (
            <>
              <Button size="sm" variant="ghost" onClick={() => setEdit(r)}>
                {t("payroll.pay.set")}
              </Button>
              {r.leavingDate && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void settle(r.employeeId)}
                >
                  {t("payroll.pay.settle")}
                </Button>
              )}
            </>
          ) : null
        }
      />
      {edit && (
        <PayModal
          payee={edit}
          onClose={() => setEdit(null)}
          onDone={() => setEdit(null)}
        />
      )}
    </>
  );
}
