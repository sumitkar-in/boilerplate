import { useBusy } from "../../hooks/useBusy";
import {
  TASK_STATUS_LIMITS,
  TASK_STATUS_CATEGORIES,
} from "@boilerplate/contracts";
import { Button, Input, Select } from "@boilerplate/ui-common";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { addStatus, type TaskStatusRow } from "../../api";
import { useAction } from "../../hooks/useAction";
import { useStatuses } from "../../hooks/useStatuses";
import { StatusRow } from "./StatusRow";

export function StatusesEditor({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const run = useAction();
  const { busy, once } = useBusy();
  const { statuses, reload } = useStatuses(projectId);
  const [name, setName] = useState("");
  const [category, setCategory] =
    useState<TaskStatusRow["category"]>("in_progress");

  async function add() {
    if (await run(() => addStatus({ projectId, name, category }))) {
      setName("");
      await reload();
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <h3>{t("tasks.statuses.title")}</h3>
      {statuses.map((status, index) => (
        <StatusRow
          key={status.id}
          status={status}
          index={index}
          all={statuses}
          onChanged={reload}
        />
      ))}
      <div className="flex flex-wrap items-end gap-2">
        <Input
          label={t("tasks.statuses.new")}
          maxLength={TASK_STATUS_LIMITS.nameLength}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Select
          label={t("tasks.statuses.category")}
          value={category}
          options={TASK_STATUS_CATEGORIES.map((value) => ({
            value,
            label: t(`tasks.statuses.categories.${value}`),
          }))}
          onChange={(e) =>
            setCategory(e.target.value as TaskStatusRow["category"])
          }
        />
        <Button
          variant="outline"
          size="sm"
          disabled={busy || !name.trim()}
          onClick={() => void once(() => add())}
        >
          {t("tasks.add")}
        </Button>
      </div>
    </div>
  );
}
