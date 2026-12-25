import {
  TASK_STATUS_CATEGORIES,
  TASK_STATUS_REQUIREMENTS,
} from "@boilerplate/contracts";
import {
  Button,
  Input,
  MultiSelectList,
  Select,
} from "@boilerplate/ui-common";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { changeStatus, removeStatus, type TaskStatusRow } from "../../api";
import { useAction } from "../../hooks/useAction";

export function StatusRow({
  status,
  index,
  all,
  onChanged,
}: {
  status: TaskStatusRow;
  index: number;
  all: TaskStatusRow[];
  onChanged: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const run = useAction();
  const [moveTo, setMoveTo] = useState("");
  const others = all.filter((s) => s.id !== status.id);
  const act = (work: () => Promise<unknown>) => void run(work).then(onChanged);
  const save = (input: Parameters<typeof changeStatus>[1]) =>
    act(() => changeStatus(status.id, input));

  return (
    <details className="rounded border border-[var(--border)] p-2">
      <summary>
        {status.name}{" "}
        <small>({t(`tasks.statuses.categories.${status.category}`)})</small>
      </summary>
      <div className="flex flex-col gap-2 pt-2">
        <Input
          label={t("tasks.statuses.name")}
          defaultValue={status.name}
          onBlur={(e) => {
            const name = e.target.value.trim();
            if (name && name !== status.name) save({ name });
          }}
        />
        <Select
          label={t("tasks.statuses.category")}
          value={status.category}
          options={TASK_STATUS_CATEGORIES.map((value) => ({
            value,
            label: t(`tasks.statuses.categories.${value}`),
          }))}
          onChange={(e) =>
            save({ category: e.target.value as TaskStatusRow["category"] })
          }
        />
        <Input
          label={t("tasks.statuses.wip")}
          type="number"
          min={1}
          defaultValue={status.wipLimit ?? ""}
          onBlur={(e) => {
            const wipLimit = e.target.value ? Number(e.target.value) : null;
            if (wipLimit !== status.wipLimit) save({ wipLimit });
          }}
        />
        <MultiSelectList
          title={t("tasks.statuses.allowedTo")}
          options={others.map((s) => ({ id: s.key, label: s.name }))}
          selected={status.allowedTo ?? []}
          onChange={(keys) => save({ allowedTo: keys.length ? keys : null })}
        />
        <MultiSelectList
          title={t("tasks.statuses.requirements")}
          options={TASK_STATUS_REQUIREMENTS.map((id) => ({
            id,
            label: t(`tasks.statuses.needs.${id}`),
          }))}
          selected={status.requirements}
          onChange={(keys) =>
            save({ requirements: keys as TaskStatusRow["requirements"] })
          }
        />
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={status.requiresApproval}
            onChange={(e) => save({ requiresApproval: e.target.checked })}
          />
          {t("tasks.statuses.requiresApproval")}
        </label>
        <div className="flex flex-wrap items-end gap-2">
          <Button
            variant="outline"
            size="sm"
            aria-label={t("tasks.statuses.up")}
            disabled={index === 0}
            onClick={() => save({ position: index - 1 })}
          >
            <ArrowUp size={14} aria-hidden="true" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            aria-label={t("tasks.statuses.down")}
            disabled={index === all.length - 1}
            onClick={() => save({ position: index + 1 })}
          >
            <ArrowDown size={14} aria-hidden="true" />
          </Button>
          <Select
            label={t("tasks.statuses.moveTo")}
            value={moveTo}
            options={[
              { value: "", label: t("tasks.statuses.none") },
              ...others.map((s) => ({ value: s.key, label: s.name })),
            ]}
            onChange={(e) => setMoveTo(e.target.value)}
          />
          <Button
            variant="outline"
            size="sm"
            aria-label={t("tasks.delete")}
            onClick={() => act(() => removeStatus(status.id, moveTo))}
          >
            <Trash2 size={14} aria-hidden="true" />
          </Button>
        </div>
      </div>
    </details>
  );
}
