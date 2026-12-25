import { TASK_PROJECT_ROLES } from "@boilerplate/contracts";
import { Select } from "@boilerplate/ui-common";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  listProjectPeople,
  removeProjectMember,
  setProjectMember,
  type TaskProjectPerson,
} from "../../api";
import { useAction } from "../../hooks/useAction";
import { GroupAccess } from "./GroupAccess";

/** Who may work in a private project. Owners and admins always can. */
export function MembersEditor({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const run = useAction();
  const [people, setPeople] = useState<TaskProjectPerson[]>([]);
  const reload = useCallback(async () => {
    await run(async () => setPeople(await listProjectPeople(projectId)));
  }, [projectId, run]);

  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload]);

  async function change(userId: string, role: string) {
    await run(() =>
      role
        ? setProjectMember(
            projectId,
            userId,
            role as NonNullable<TaskProjectPerson["role"]>,
          )
        : removeProjectMember(projectId, userId),
    );
    await reload();
  }

  return (
    <div className="flex flex-col gap-2">
      <h3>{t("tasks.access.members")}</h3>
      <p className="text-xs opacity-70">{t("tasks.access.hint")}</p>
      {people.map((person) => (
        <Select
          key={person.userId}
          label={person.name || person.email}
          value={person.role ?? ""}
          options={[
            { value: "", label: t("tasks.access.noAccess") },
            ...TASK_PROJECT_ROLES.map((value) => ({
              value,
              label: t(`tasks.access.roles.${value}`),
            })),
          ]}
          onChange={(e) => void change(person.userId, e.target.value)}
        />
      ))}
      <GroupAccess projectId={projectId} />
    </div>
  );
}
