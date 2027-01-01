import { useTranslation } from "react-i18next";
import { Button, useAccess } from "@boilerplate/ui-common";
import type { HrProfile } from "../api/people";
import type { ProfileAction } from "./ProfileActionModal";

type Props = {
  profile: HrProfile;
  hasIdentifiers: boolean;
  onAction: (action: ProfileAction) => void;
};

export function ProfileHeader({ profile: p, hasIdentifiers, onAction }: Props) {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const action = (name: ProfileAction) => (
    <Button onClick={() => onAction(name)}>
      {t(`people.actions.${name}`)}
    </Button>
  );
  return (
    <>
      <h2>
        {p.employeeCode} · {p.name}
      </h2>
      <p>
        {t(`people.types.${p.type}`)} · {t(`people.workTimes.${p.workTime}`)} ·{" "}
        {p.designation ?? "—"} · {p.joiningDate}
        {p.leavingDate ? ` → ${p.leavingDate}` : ""} ·{" "}
        {t(`people.statuses.${p.status}`)}
      </p>
      {(p.confirmationDate || p.probationEndDate) && (
        <p>
          {p.confirmationDate
            ? `${t("people.profiles.confirmationDate")}: ${p.confirmationDate}`
            : `${t("people.profiles.probationEndDate")}: ${p.probationEndDate}`}
        </p>
      )}
      {canConfigure && (
        <div className="mb-4 flex max-md:flex-wrap gap-2">
          {!p.leavingDate && !p.confirmationDate && action("confirm")}
          {p.status !== "left" && action("leave")}
          {p.status === "left" && action("rejoin")}
          {action("payroll")}
          {hasIdentifiers && action("identifier")}
        </div>
      )}
    </>
  );
}
