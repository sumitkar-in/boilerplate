import { TASK_PROJECT_ROLES } from "@boilerplate/contracts";
import { Select } from "@boilerplate/ui-common";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  listProjectGroups,
  removeProjectGroup,
  setProjectGroup,
  type TaskProjectGroup,
} from "../../api";
import { useAction } from "../../hooks/useAction";

/** The role each user group has in this project. */
export function GroupAccess({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const run = useAction();
  const [groups, setGroups] = useState<TaskProjectGroup[]>([]);
  const reload = useCallback(async () => {
    await run(async () => setGroups(await listProjectGroups(projectId)));
  }, [projectId, run]);

  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload]);

  if (!groups.length) return null;
  const change = async (groupId: string, role: string) => {
    await run(() =>
      role
        ? setProjectGroup(
            projectId,
            groupId,
            role as NonNullable<TaskProjectGroup["role"]>,
          )
        : removeProjectGroup(projectId, groupId),
    );
    await reload();
  };

  return (
    <div className="flex flex-col gap-2">
      <h3>{t("tasks.access.groups")}</h3>
      {groups.map((group) => (
        <Select
          key={group.groupId}
          label={group.name}
          value={group.role ?? ""}
          options={[
            { value: "", label: t("tasks.access.noAccess") },
            ...TASK_PROJECT_ROLES.map((value) => ({
              value,
              label: t(`tasks.access.roles.${value}`),
            })),
          ]}
          onChange={(e) => void change(group.groupId, e.target.value)}
        />
      ))}
    </div>
  );
}
