import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import {
  Button,
  AdvancedDataTable,
  useAccess,
  useAsyncData,
  useToast,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import {
  closureLetterFile,
  statementFile,
  getAccount,
  getEvents,
  getSchedule,
  type AccountAction,
  type LoanEvent,
  type ScheduleLine,
} from "../api/loans";
import { AccountActionModal } from "../components/AccountActionModal";
import { money, percent, saveBlob } from "../components/money";

const col = <T,>(
  key: string,
  title: string,
  v: (r: T) => string,
): AdvancedTableColumn<T> => ({
  key,
  title,
  filterable: false,
  sortable: false,
  getValue: v,
});

/** One account: its terms, the repayment schedule, the event log, and the actions that post. */
export function AccountDetailPage() {
  const { t, i18n } = useTranslation();
  const { id = "" } = useParams();
  const { canConfigure } = useAccess();
  const [action, setAction] = useState<AccountAction | null>(null);
  const failed = t("loans.loadFailed");
  const load = useCallback(
    () =>
      Promise.all([getAccount(id), getSchedule(id), getEvents(id)]).then(
        ([account, schedule, events]) => ({ account, schedule, events }),
      ),
    [id],
  );
  const { data, reload } = useAsyncData(load, failed);
  const { showToast } = useToast();
  const download = (file: Promise<Blob>, name: string) =>
    void file
      .then((blob) => saveBlob(blob, `loan-${name}.pdf`))
      .catch((e: unknown) =>
        showToast(e instanceof Error ? e.message : failed, "error"),
      );
  if (!data) return null;
  const { account: a, schedule, events } = data;
  const m = (v: string) => money(v, a.currency, i18n.language);
  const scheduleCols = [
    col<ScheduleLine>("seq", "#", (r) => String(r.seq)),
    col<ScheduleLine>("due", t("loans.schedule.due"), (r) => r.dueDate),
    col<ScheduleLine>("principal", t("loans.schedule.principal"), (r) =>
      m(r.principalMinor),
    ),
    col<ScheduleLine>("interest", t("loans.schedule.interest"), (r) =>
      m(r.interestMinor),
    ),
    col<ScheduleLine>("balance", t("loans.schedule.balance"), (r) =>
      m(r.balanceMinor),
    ),
  ];
  const eventCols = [
    col<LoanEvent>("date", t("loans.actions.date"), (r) => r.eventDate),
    col<LoanEvent>("type", t("loans.events.type"), (r) =>
      t(`loans.events.types.${r.type}`),
    ),
    col<LoanEvent>("principal", t("loans.schedule.principal"), (r) =>
      m(r.principalMinor),
    ),
    col<LoanEvent>("interest", t("loans.schedule.interest"), (r) =>
      m(r.interestMinor),
    ),
    col<LoanEvent>("penalty", t("loans.events.penalty"), (r) =>
      m(r.penaltyMinor),
    ),
  ];
  const can = (...s: string[]) => canConfigure && s.includes(a.status);
  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("loans.accounts.title")}
    >
      <div className="ui-page-body">
        <h2>{a.accountNo}</h2>
        <p>
          {a.partyRef} · {m(a.principalMinor)} · {percent(a.rateBp)} ·{" "}
          {t("loans.accounts.termMonths", { n: a.termMonths })} ·{" "}
          {t(`loans.statuses.${a.status}`)}
        </p>
        <p>
          {t("loans.accounts.outstanding")}: {m(a.outstandingMinor)} ·{" "}
          {t("loans.accounts.accrued")}: {m(a.accruedMinor)}
        </p>
        <div className="mb-4 flex max-md:flex-wrap gap-2">
          <Button
            variant="ghost"
            onClick={() => download(statementFile(id), "statement")}
          >
            {t("loans.actions.statement")}
          </Button>
          {a.status === "closed" && (
            <Button
              variant="ghost"
              onClick={() => download(closureLetterFile(id), "closure")}
            >
              {t("loans.actions.closureLetter")}
            </Button>
          )}
          {a.approvalStatus && a.approvalStatus !== "approved" && (
            <span>{t(`loans.approval.${a.approvalStatus}`)}</span>
          )}
          {can("draft") && (
            <Button variant="primary" onClick={() => setAction("disburse")}>
              {t("loans.actions.disburse")}
            </Button>
          )}
          {can("active") && (
            <>
              <Button variant="primary" onClick={() => setAction("repay")}>
                {t("loans.actions.repay")}
              </Button>
              <Button onClick={() => setAction("prepay")}>
                {t("loans.actions.prepay")}
              </Button>
            </>
          )}
        </div>
        <h3>{t("loans.schedule.title")}</h3>
        <AdvancedDataTable<ScheduleLine>
          data={schedule}
          columns={scheduleCols}
          rowKey={(r) => r.id}
          emptyMessage={t("loans.schedule.empty")}
        />
        <h3>{t("loans.events.title")}</h3>
        <AdvancedDataTable<LoanEvent>
          data={events}
          columns={eventCols}
          rowKey={(r) => r.id}
          emptyMessage={t("loans.events.empty")}
        />
      </div>
      {action && (
        <AccountActionModal
          accountId={id}
          action={action}
          onClose={() => setAction(null)}
          onDone={() => void reload()}
        />
      )}
    </section>
  );
}
