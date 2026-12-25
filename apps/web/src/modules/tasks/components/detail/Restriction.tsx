import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { getTaskAccess, setTaskAccess, type TaskAccess } from "../../api";
import { useAction } from "../../hooks/useAction";

/** Limit one task to named people. */
export function Restriction({ taskId }: { taskId: string }) {
  const { t } = useTranslation();
  const run = useAction();
  const [access, setAccess] = useState<TaskAccess | null>(null);
  const reload = useCallback(async () => {
    await run(async () => setAccess(await getTaskAccess(taskId)));
  }, [taskId, run]);

  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload]);

  if (!access) return null;
  const listed = access.people.filter((p) => p.listed).map((p) => p.userId);
  const save = async (restricted: boolean, userIds: string[]) => {
    await run(() => setTaskAccess(taskId, { restricted, userIds }));
    await reload();
  };

  return (
    <section aria-label={t("tasks.restrict.title")}>
      <h3>{t("tasks.restrict.title")}</h3>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={access.restricted}
          onChange={(e) => void save(e.target.checked, listed)}
        />
        {t("tasks.restrict.only")}
      </label>
      {access.restricted && (
        <>
          <p className="text-xs opacity-70">{t("tasks.restrict.hint")}</p>
          {access.people.map((person) => (
            <label
              key={person.userId}
              className="flex items-center gap-2 text-sm"
            >
              <input
                type="checkbox"
                checked={person.listed}
                onChange={(e) =>
                  void save(
                    true,
                    e.target.checked
                      ? [...listed, person.userId]
                      : listed.filter((id) => id !== person.userId),
                  )
                }
              />
              {person.name || person.email}
            </label>
          ))}
        </>
      )}
    </section>
  );
}
