import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAccess, useAsyncData, useToast } from "@boilerplate/ui-common";
import {
  currentRegister,
  listSessions,
  type RegisterSession,
} from "../api/register";
import { moneyColumn, textColumn } from "../components/billColumns";
import { CustomerHistory } from "../components/CustomerHistory";
import { CashMovementForm } from "../components/register/CashMovementForm";
import { CloseRegisterForm } from "../components/register/CloseRegisterForm";
import { DiscountApprovals } from "../components/register/DiscountApprovals";
import { DiscountSettings } from "../components/register/DiscountSettings";
import { PrinterSettings } from "../components/register/PrinterSettings";
import { CashierReport } from "../components/register/CashierReport";
import { TerminalSettings } from "../components/register/TerminalSettings";
import { OpenRegisterForm } from "../components/register/OpenRegisterForm";
import { RegisterSettings } from "../components/register/RegisterSettings";
import { useBaseCurrency } from "../components/useBaseCurrency";

export function RegisterPage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { canConfigure } = useAccess();
  const currency = useBaseCurrency();
  const failed = t("retail.failed");
  const { data, reload } = useAsyncData(currentRegister, failed);
  // Bumped after each change so the history loads again.
  const [version, setVersion] = useState(0);
  const load = useCallback(
    (q: Parameters<typeof listSessions>[0]) => listSessions(q),
    [version],
  );
  const columns = useMemo(
    () => [
      textColumn<RegisterSession>(
        "till",
        t("retail.register.till"),
        (r) => r.till,
      ),
      textColumn<RegisterSession>("opened", t("retail.register.opened"), (r) =>
        new Date(r.openedAt).toLocaleString(),
      ),
      textColumn<RegisterSession>("closed", t("retail.register.closed"), (r) =>
        r.closedAt ? new Date(r.closedAt).toLocaleString() : "",
      ),
      moneyColumn<RegisterSession>(
        "difference",
        t("retail.register.difference"),
        (r) => r.differenceMinor ?? "0",
        (r) => r.currency,
      ),
    ],
    [t],
  );

  async function run(job: () => Promise<unknown>) {
    try {
      await job();
      await reload();
      setVersion((v) => v + 1);
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  }
  const session = data?.session;

  return (
    <div className="flex flex-col gap-6 p-4">
      <h1 className="text-lg font-semibold">{t("retail.register.title")}</h1>
      {data && !session && <OpenRegisterForm currency={currency} run={run} />}
      {session && data?.totals && (
        <div className="flex flex-wrap gap-8">
          <CloseRegisterForm
            sessionId={session.id}
            currency={session.currency}
            totals={data.totals}
            run={run}
          />
          <CashMovementForm
            sessionId={session.id}
            currency={session.currency}
            run={run}
          />
        </div>
      )}
      <CustomerHistory<RegisterSession>
        title={t("retail.register.history")}
        load={load}
        columns={columns}
        rowKey={(r) => r.id}
      />
      <CashierReport currency={currency} />
      <PrinterSettings />
      {canConfigure && <DiscountApprovals />}
      {canConfigure && <DiscountSettings />}
      {canConfigure && <RegisterSettings />}
      {canConfigure && <TerminalSettings />}
    </div>
  );
}
