import { useTranslation } from "react-i18next";
import { Button, useAsyncData, useToast } from "@boilerplate/ui-common";
import { claimHoliday, optionalHolidays, withdrawHoliday } from "../api/leave";

/** The optional holidays a person may still claim this year, and the ones they have. */
export function OptionalHolidays() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("leave.loadFailed");
  const { data, reload } = useAsyncData(optionalHolidays, failed);
  if (!data || (!data.open.length && !data.claims.length)) return null;

  async function run(work: () => Promise<unknown>) {
    try {
      await work();
      await reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  }

  return (
    <div className="mb-3">
      <h3>
        {t("leave.optional.title", { used: data.used, quota: data.quota })}
      </h3>
      <ul>
        {data.claims
          .filter((c) => c.status !== "withdrawn")
          .map((c) => (
            <li key={c.id} className="flex items-center gap-2">
              {c.holidayDate} · {c.name} ·{" "}
              {t(`leave.optional.status.${c.status}`)}
              {(c.status === "pending" || c.status === "approved") && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void run(() => withdrawHoliday(c.id))}
                >
                  {t("leave.optional.withdraw")}
                </Button>
              )}
            </li>
          ))}
        {data.open.map((h) => (
          <li key={h.id} className="flex items-center gap-2">
            {h.holidayDate} · {h.name}
            <Button
              size="sm"
              onClick={() => void run(() => claimHoliday(h.id))}
            >
              {t("leave.optional.claim")}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
