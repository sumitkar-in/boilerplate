import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useAsyncData } from "@boilerplate/ui-common";
import { endOtherSessions, endSession, listSessions } from "./sessionsApi";

/** Where you are signed in, with a way to sign any of it out. */
export function SessionsPanel() {
  const { t } = useTranslation();
  const [version, setVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    void version;
    return listSessions();
  }, [version]);
  const { data } = useAsyncData(load, t("common.failed"));

  async function run(action: () => Promise<unknown>) {
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("common.failed"));
    }
    setVersion((v) => v + 1);
  }

  return (
    <div className="mt-6">
      <div className="mb-2 flex max-md:flex-wrap items-center justify-between max-md:gap-2">
        <h2 className="text-lg font-semibold">{t("sessions.title")}</h2>
        {(data?.length ?? 0) > 1 && (
          <Button onClick={() => void run(endOtherSessions)}>
            {t("sessions.endOthers")}
          </Button>
        )}
      </div>
      <p className="mb-2 text-sm opacity-70">{t("sessions.note")}</p>
      {error && <p className="security-error">{error}</p>}
      <ul className="divide-y">
        {data?.map((s) => (
          <li key={s.id} className="flex items-center justify-between py-2">
            <div className="min-w-0">
              <p className="truncate">
                {s.userAgent ?? t("sessions.unknownDevice")}
              </p>
              <p className="text-sm opacity-70">
                {[
                  s.ip,
                  t("sessions.signedIn", {
                    when: new Date(s.signedInAt).toLocaleString(),
                  }),
                  t("sessions.lastUsed", {
                    when: new Date(s.lastUsedAt).toLocaleString(),
                  }),
                  s.support && t("sessions.support"),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            {s.current ? (
              <span className="text-sm font-medium">
                {t("sessions.current")}
              </span>
            ) : (
              <Button onClick={() => void run(() => endSession(s.id))}>
                {t("sessions.end")}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
