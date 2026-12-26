import {
  NOTIFICATION_PREFERENCE_CHANNELS,
  NOTIFICATION_TYPES,
  type NotificationPreference,
} from "@boilerplate/contracts";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { DigestChoice } from "./DigestChoice";
import { listPreferences, savePreference } from "./api";

/** The person's own choices, so it sits outside the company's settings. */
export function PreferencesPage() {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState<NotificationPreference[]>([]);
  const [error, setError] = useState("");
  const fail = useCallback(
    (err: unknown) => setError(err instanceof Error ? err.message : String(err)),
    [],
  );

  useEffect(() => {
    listPreferences().then(setChosen, fail);
  }, [fail]);

  return (
    <section className="flex flex-col gap-3">
      <Link to="/notifications">{t("inbox.back")}</Link>
      <h1>{t("inbox.preferences")}</h1>
      {error && <p role="alert">{error}</p>}
      <DigestChoice fail={fail} />
      {NOTIFICATION_TYPES.map((type) => (
        <fieldset key={type} className="card flex items-center gap-4">
          <legend>{t(`inbox.type.${type.replaceAll(".", "_")}`)}</legend>
          {NOTIFICATION_PREFERENCE_CHANNELS.map((channel) => (
            <label key={channel} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={
                  chosen.find((p) => p.type === type && p.channel === channel)
                    ?.enabled ?? false
                }
                onChange={(event) =>
                  void savePreference({
                    type,
                    channel,
                    enabled: event.target.checked,
                  }).then(setChosen, fail)
                }
              />
              {t(`inbox.channel.${channel}`)}
            </label>
          ))}
        </fieldset>
      ))}
    </section>
  );
}
