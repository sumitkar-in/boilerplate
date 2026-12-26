import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useAsyncData } from "@boilerplate/ui-common";
import { myResignations, resign, withdrawResignation } from "../api/exits";
import { useExitAct } from "./useExitAct";

/** Giving notice, and where it stands. */
export function ResignationSection() {
  const { t } = useTranslation();
  const act = useExitAct();
  const { data, reload } = useAsyncData(myResignations, t("people.loadFailed"));
  const [lastDay, setLastDay] = useState("");
  const [reason, setReason] = useState("");
  const latest = data?.[0];
  const open = latest?.status === "pending" || latest?.status === "approved";

  return (
    <section aria-label={t("people.exits.resignation")}>
      <h3>{t("people.exits.resignation")}</h3>
      {latest && (
        <p>
          {t("people.exits.mine", {
            date: latest.lastWorkingDay,
            status: t(`people.exits.statuses.${latest.status}`),
          })}
        </p>
      )}
      {latest?.status === "pending" && (
        <Button
          variant="ghost"
          onClick={() => void act(withdrawResignation).then(() => reload())}
        >
          {t("people.exits.withdraw")}
        </Button>
      )}
      {!open && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void act(() => resign({ lastWorkingDay: lastDay, reason })).then(
              () => reload(),
            );
          }}
        >
          <label>
            {t("people.exits.lastDay")}{" "}
            <input
              type="date"
              required
              value={lastDay}
              onChange={(e) => setLastDay(e.target.value)}
            />
          </label>{" "}
          <label>
            {t("people.exits.reason")}{" "}
            <input
              required
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>{" "}
          <Button type="submit">{t("people.exits.submit")}</Button>
        </form>
      )}
    </section>
  );
}
