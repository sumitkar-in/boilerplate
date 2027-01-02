import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { getTaskAccess, setTaskAccess, type TaskAccess } from "../../api";
import { useAction } from "../../hooks/useAction";
import { useDraftSave } from "../../hooks/useDraftSave";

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

  const [{ restricted, userIds }, save] = useDraftSave(
    {
      restricted: access?.restricted ?? false,
      userIds:
        access?.people.filter((p) => p.listed).map((p) => p.userId) ?? [],
    },
    async (next) => {
      await run(() => setTaskAccess(taskId, next));
      await reload();
    },
  );
  if (!access) return null;

  return (
    <section aria-label={t("tasks.restrict.title")}>
      <h3>{t("tasks.restrict.title")}</h3>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={restricted}
          onChange={(e) => save({ restricted: e.target.checked, userIds })}
        />
        {t("tasks.restrict.only")}
      </label>
      {restricted && (
        <>
          <p className="text-xs opacity-70">{t("tasks.restrict.hint")}</p>
          {access.people.map((person) => (
            <label
              key={person.userId}
              className="flex items-center gap-2 text-sm"
            >
              <input
                type="checkbox"
                checked={userIds.includes(person.userId)}
                onChange={(e) =>
                  save({
                    restricted,
                    userIds: e.target.checked
                      ? [...userIds, person.userId]
                      : userIds.filter((id) => id !== person.userId),
                  })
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
