import { col } from "../components/col";
import { HistoryTables } from "../components/HistoryTables";
import { StintsTable } from "../components/StintsTable";
import { PersonalSection } from "../components/PersonalSection";
import { AccountLinkSection } from "../components/AccountLinkSection";
import { DocumentsSection } from "../components/DocumentsSection";
import { BackgroundSection } from "../components/BackgroundSection";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import {
  AdvancedDataTable,
  Button,
  useAccess,
  useAsyncData,
} from "@boilerplate/ui-common";
import {
  getHistory,
  getIdentifiers,
  getPayrollStatus,
  getProfile,
  getStints,
  type HrIdentifier,
  type HrPayrollEntry,
} from "../api/people";
import {
  ProfileActionModal,
  type ProfileAction,
} from "../components/ProfileActionModal";

/** One employee's HR record: dates, masked identifiers, employment history and payroll status. */
export function ProfileDetailPage() {
  const { t } = useTranslation();
  const { employeeId = "" } = useParams();
  const { canConfigure } = useAccess();
  const [action, setAction] = useState<ProfileAction | null>(null);
  const failed = t("people.loadFailed");
  const load = useCallback(
    () =>
      Promise.all([
        getProfile(employeeId),
        getHistory(employeeId),
        getStints(employeeId),
        getPayrollStatus(employeeId).catch(() => [] as HrPayrollEntry[]),
        // Identifiers need their own permission: a refusal just hides the section.
        getIdentifiers(employeeId).catch(() => null),
      ]).then(([profile, history, stints, payroll, identifiers]) => ({
        profile,
        history,
        stints,
        payroll,
        identifiers,
      })),
    [employeeId],
  );
  const { data, reload } = useAsyncData(load, failed);
  if (!data) return null;
  const { profile: p, history, stints, payroll, identifiers } = data;
  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("people.profiles.title")}
    >
      <div className="ui-page-body">
        <h2>
          {p.employeeCode} · {p.name}
        </h2>
        <p>
          {t(`people.types.${p.type}`)} · {p.designation ?? "—"} ·{" "}
          {p.joiningDate}
          {p.leavingDate ? ` → ${p.leavingDate}` : ""} ·{" "}
          {p.isActive ? t("people.statuses.active") : t("people.statuses.left")}
        </p>
        {(p.confirmationDate || p.probationEndDate) && (
          <p>
            {p.confirmationDate
              ? `${t("people.profiles.confirmationDate")}: ${p.confirmationDate}`
              : `${t("people.profiles.probationEndDate")}: ${p.probationEndDate}`}
          </p>
        )}
        {canConfigure && (
          <div className="mb-4 flex gap-2">
            {p.isActive && !p.confirmationDate && (
              <Button onClick={() => setAction("confirm")}>
                {t("people.actions.confirm")}
              </Button>
            )}
            {p.isActive && (
              <Button onClick={() => setAction("leave")}>
                {t("people.actions.leave")}
              </Button>
            )}
            {!p.isActive && (
              <Button onClick={() => setAction("rejoin")}>
                {t("people.actions.rejoin")}
              </Button>
            )}
            <Button onClick={() => setAction("payroll")}>
              {t("people.actions.payroll")}
            </Button>
            {identifiers && (
              <Button onClick={() => setAction("identifier")}>
                {t("people.actions.identifier")}
              </Button>
            )}
          </div>
        )}
        {identifiers && (
          <>
            <h3>{t("people.identifiers.title")}</h3>
            <AdvancedDataTable<HrIdentifier>
              data={identifiers}
              rowKey={(r) => r.kind}
              emptyMessage={t("people.identifiers.empty")}
              columns={[
                col("kind", t("people.identifiers.kind"), (r: HrIdentifier) =>
                  t(`people.identifierKinds.${r.kind}`),
                ),
                col(
                  "value",
                  t("people.identifiers.value"),
                  (r: HrIdentifier) => r.value,
                ),
              ]}
            />
          </>
        )}
        {canConfigure && <AccountLinkSection employeeId={employeeId} />}
        <PersonalSection employeeId={employeeId} />
        <BackgroundSection employeeId={employeeId} />
        <DocumentsSection employeeId={employeeId} />
        <StintsTable stints={stints} />
        <HistoryTables history={history} payroll={payroll} />
      </div>
      {action && (
        <ProfileActionModal
          employeeId={employeeId}
          action={action}
          onClose={() => setAction(null)}
          onDone={() => void reload()}
        />
      )}
    </section>
  );
}
