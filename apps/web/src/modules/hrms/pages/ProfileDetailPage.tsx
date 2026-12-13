import { col } from "../components/col";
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
  type HrHistory,
  type HrIdentifier,
  type HrPayrollEntry,
} from "../api/hrms";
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
  const failed = t("hrms.loadFailed");
  const load = useCallback(
    () =>
      Promise.all([
        getProfile(employeeId),
        getHistory(employeeId),
        getPayrollStatus(employeeId).catch(() => [] as HrPayrollEntry[]),
        // Identifiers need their own permission: a refusal just hides the section.
        getIdentifiers(employeeId).catch(() => null),
      ]).then(([profile, history, payroll, identifiers]) => ({
        profile,
        history,
        payroll,
        identifiers,
      })),
    [employeeId],
  );
  const { data, reload } = useAsyncData(load, failed);
  if (!data) return null;
  const { profile: p, history, payroll, identifiers } = data;
  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("hrms.profiles.title")}
    >
      <div className="ui-page-body">
        <h2>
          {p.employeeCode} · {p.name}
        </h2>
        <p>
          {t(`hrms.types.${p.type}`)} · {p.designation ?? "—"} · {p.joiningDate}
          {p.leavingDate ? ` → ${p.leavingDate}` : ""} ·{" "}
          {p.isActive ? t("hrms.statuses.active") : t("hrms.statuses.left")}
        </p>
        {canConfigure && (
          <div className="mb-4 flex gap-2">
            {p.isActive && (
              <Button onClick={() => setAction("leave")}>
                {t("hrms.actions.leave")}
              </Button>
            )}
            <Button onClick={() => setAction("payroll")}>
              {t("hrms.actions.payroll")}
            </Button>
            {identifiers && (
              <Button onClick={() => setAction("identifier")}>
                {t("hrms.actions.identifier")}
              </Button>
            )}
          </div>
        )}
        {identifiers && (
          <>
            <h3>{t("hrms.identifiers.title")}</h3>
            <AdvancedDataTable<HrIdentifier>
              data={identifiers}
              rowKey={(r) => r.kind}
              emptyMessage={t("hrms.identifiers.empty")}
              columns={[
                col("kind", t("hrms.identifiers.kind"), (r: HrIdentifier) =>
                  t(`hrms.identifierKinds.${r.kind}`),
                ),
                col(
                  "value",
                  t("hrms.identifiers.value"),
                  (r: HrIdentifier) => r.value,
                ),
              ]}
            />
          </>
        )}
        <h3>{t("hrms.history.title")}</h3>
        <AdvancedDataTable<HrHistory>
          data={history}
          rowKey={(r) => r.id}
          emptyMessage={t("hrms.history.empty")}
          columns={[
            col("date", t("hrms.history.date"), (r: HrHistory) => r.eventDate),
            col("event", t("hrms.history.event"), (r: HrHistory) =>
              t(`hrms.history.events.${r.event}`),
            ),
          ]}
        />
        <h3>{t("hrms.payroll.title")}</h3>
        <AdvancedDataTable<HrPayrollEntry>
          data={payroll}
          rowKey={(r) => r.id}
          emptyMessage={t("hrms.payroll.empty")}
          columns={[
            col(
              "month",
              t("hrms.payroll.month"),
              (r: HrPayrollEntry) => r.effectiveMonth,
            ),
            col("status", t("hrms.profiles.status"), (r: HrPayrollEntry) =>
              t(`hrms.payrollStatuses.${r.status}`),
            ),
            col(
              "remarks",
              t("hrms.payroll.remarks"),
              (r: HrPayrollEntry) => r.remarks ?? "",
            ),
          ]}
        />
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
