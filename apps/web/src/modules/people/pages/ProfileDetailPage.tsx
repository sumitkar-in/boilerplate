import { ProfileHeader } from "../components/ProfileHeader";
import { BankChangePanel } from "../components/BankChangePanel";
import { IdentifiersTable } from "../components/IdentifiersTable";
import { HistoryTables } from "../components/HistoryTables";
import { StintsTable } from "../components/StintsTable";
import { PersonalSection } from "../components/PersonalSection";
import { AccountLinkSection } from "../components/AccountLinkSection";
import { DocumentsSection } from "../components/DocumentsSection";
import { JobSection } from "../components/JobSection";
import { usePlacementOptions } from "../components/usePlacementOptions";
import { BackgroundSection } from "../components/BackgroundSection";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { useAccess, useAsyncData } from "@boilerplate/ui-common";
import {
  getHistory,
  getIdentifiers,
  getPayrollStatus,
  getProfile,
  getStints,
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
  const options = usePlacementOptions();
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
        <ProfileHeader
          profile={p}
          hasIdentifiers={identifiers !== null}
          onAction={setAction}
        />
        {identifiers && (
          <>
            <IdentifiersTable identifiers={identifiers} />
            <BankChangePanel
              employeeId={employeeId}
              identifiers={identifiers}
            />
          </>
        )}
        {canConfigure && <AccountLinkSection employeeId={employeeId} />}
        <PersonalSection employeeId={employeeId} />
        <JobSection
          employeeId={employeeId}
          options={options}
          onChanged={() => void reload()}
        />
        <BackgroundSection employeeId={employeeId} />
        <DocumentsSection employeeId={employeeId} />
        <StintsTable stints={stints} />
        <HistoryTables history={history} payroll={payroll} options={options} />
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
