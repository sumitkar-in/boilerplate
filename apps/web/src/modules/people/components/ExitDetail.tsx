import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useAccess, useAsyncData } from "@boilerplate/ui-common";
import {
  approveExit,
  clearArea,
  exitDetail,
  rejectExit,
  saveInterview,
} from "../api/exits";
import { useExitAct } from "./useExitAct";

/** One exit: decide it, clear each area, and keep what was said on the way out. */
export function ExitDetail({
  id,
  onChanged,
}: {
  id: string;
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const act = useExitAct();
  const load = useCallback(() => exitDetail(id), [id]);
  const { data, reload } = useAsyncData(load, t("people.loadFailed"));
  const [day, setDay] = useState("");
  const [notes, setNotes] = useState<string | null>(null);
  if (!data) return null;
  const done = async (work: () => Promise<unknown>) => {
    if (!(await act(work))) return;
    await reload();
    onChanged();
  };

  return (
    <section aria-label={data.reason}>
      <p>
        {data.reason} ·{" "}
        {t("people.exits.shortfall", { days: data.shortfallDays })}
      </p>
      {canConfigure && data.status === "pending" && (
        <p>
          <input
            type="date"
            aria-label={t("people.exits.lastDay")}
            value={day || data.lastWorkingDay}
            onChange={(e) => setDay(e.target.value)}
          />{" "}
          <Button
            onClick={() =>
              void done(() => approveExit(id, day || data.lastWorkingDay))
            }
          >
            {t("people.exits.approve")}
          </Button>{" "}
          <Button
            variant="ghost"
            onClick={() => void done(() => rejectExit(id))}
          >
            {t("people.exits.reject")}
          </Button>
        </p>
      )}
      <ul>
        {data.clearances.map((c) => (
          <li key={c.id}>
            {c.area}:{" "}
            {c.clearedAt
              ? `${t("people.exits.cleared")} ${c.note ?? ""}`
              : canConfigure && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void done(() => clearArea(id, c.id, ""))}
                  >
                    {t("people.exits.clear")}
                  </Button>
                )}
          </li>
        ))}
      </ul>
      {canConfigure && (
        <p>
          <textarea
            aria-label={t("people.exits.interview")}
            placeholder={t("people.exits.interview")}
            value={notes ?? data.interview ?? ""}
            onChange={(e) => setNotes(e.target.value)}
          />{" "}
          <Button
            variant="ghost"
            disabled={!notes?.trim()}
            onClick={() => void done(() => saveInterview(id, notes!))}
          >
            {t("people.save")}
          </Button>
        </p>
      )}
    </section>
  );
}
