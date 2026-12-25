import { useTranslation } from "react-i18next";
import { Button, useAccess } from "@boilerplate/ui-common";
import type { HrJobChange, HrSuspension } from "../api/lifecycle";
import { describeChanges } from "./describeChanges";
import type { PlacementOptions } from "./usePlacementOptions";

type Props = {
  changes: HrJobChange[];
  suspensions: HrSuspension[];
  options: PlacementOptions | null;
  onCancel: (id: string) => void;
  onEnd: (id: string) => void;
};

export function JobList({
  changes,
  suspensions,
  options,
  onCancel,
  onEnd,
}: Props) {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  return (
    <ul>
      {changes.map((c) => (
        <li key={c.id} className="flex items-center gap-2">
          <span>
            {c.effectiveDate} · {t(`people.history.events.${c.kind}`)} ·{" "}
            {describeChanges(c.changes, options, t)} ·{" "}
            {t(`people.job.statuses.${c.status}`)}
            {c.reason ? ` · ${c.reason}` : ""}
          </span>
          {canConfigure && c.status === "pending" && (
            <Button size="sm" variant="ghost" onClick={() => onCancel(c.id)}>
              {t("people.cancel")}
            </Button>
          )}
        </li>
      ))}
      {suspensions.map((s) => (
        <li key={s.id} className="flex items-center gap-2">
          <span>
            {t("people.statuses.suspended")} · {s.fromDate} → {s.toDate ?? ""} ·{" "}
            {s.reason}
          </span>
          {canConfigure && !s.toDate && (
            <Button size="sm" variant="ghost" onClick={() => onEnd(s.id)}>
              {t("people.job.end")}
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}
