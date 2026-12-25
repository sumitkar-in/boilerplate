import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@boilerplate/ui-common";
import type { Assignment, Shift } from "../api/attendance";
import { targetName, type Targets } from "../targets";

type Props = {
  assignments: Assignment[];
  shifts: Shift[];
  targets: Targets;
  removeIcon: ReactNode;
  onRemove: (id: string) => void;
};

export function AssignmentList(props: Props) {
  const { t } = useTranslation();
  const { assignments, shifts, targets, removeIcon, onRemove } = props;
  return (
    <>
      <h3>{t("attendance.assignments")}</h3>
      <ul>
        {assignments.map((a) => (
          <li key={a.id} className="flex items-center gap-2">
            <span>
              {targetName(targets, t, a.targetType, a.targetId)} ·{" "}
              {shifts.find((s) => s.id === a.shiftId)?.name} · {a.fromDate} –{" "}
              {a.toDate ?? t("attendance.ongoing")}
            </span>
            <Button
              size="sm"
              variant="ghost"
              aria-label={t("attendance.remove")}
              onClick={() => onRemove(a.id)}
            >
              {removeIcon}
            </Button>
          </li>
        ))}
      </ul>
    </>
  );
}
