import {
  TASK_PRIORITIES,
  TASK_RULE_LIMITS,
  TASK_RULE_TRIGGERS,
  TASK_TYPES,
  type TaskRuleTrigger,
} from "@boilerplate/contracts";
import { Button, Input, Select } from "@boilerplate/ui-common";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { TaskRuleInput, TaskStatusRow } from "../../api";
import { RuleActionRow } from "./RuleActionRow";

const NEW_ACTION = { type: "set_priority", priority: "high" } as const;

export function RuleForm({
  initial,
  statuses,
  onSave,
  onCancel,
}: {
  initial: TaskRuleInput;
  statuses: TaskStatusRow[];
  onSave: (input: TaskRuleInput) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [rule, setRule] = useState(initial);
  const set = (patch: Partial<TaskRuleInput>) =>
    setRule((r) => ({ ...r, ...patch }));
  const any = { value: "", label: t("tasks.rules.any") };
  const condition = (patch: TaskRuleInput["conditions"]) =>
    set({ conditions: { ...rule.conditions, ...patch } });
  const timed = rule.trigger === "in_status_for";

  return (
    <form
      className="card flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(rule);
      }}
    >
      <Input
        label={t("tasks.rules.name")}
        value={rule.name}
        maxLength={80}
        required
        onChange={(e) => set({ name: e.target.value })}
      />
      <Select
        label={t("tasks.rules.when")}
        value={rule.trigger}
        options={TASK_RULE_TRIGGERS.map((value) => ({
          value,
          label: t(`tasks.rules.triggers.${value}`),
        }))}
        onChange={(e) => set({ trigger: e.target.value as TaskRuleTrigger })}
      />
      {(timed || rule.trigger === "status_changed") && (
        <Select
          label={t("tasks.rules.status")}
          value={rule.triggerStatus ?? ""}
          options={[
            any,
            ...statuses.map((s) => ({ value: s.key, label: s.name })),
          ]}
          onChange={(e) => set({ triggerStatus: e.target.value || undefined })}
        />
      )}
      {timed && (
        <Input
          label={t("tasks.rules.hours")}
          type="number"
          min={1}
          max={TASK_RULE_LIMITS.hours}
          required
          value={rule.triggerHours ?? ""}
          onChange={(e) =>
            set({ triggerHours: Number(e.target.value) || undefined })
          }
        />
      )}
      <div className="flex flex-wrap items-end gap-2">
        <Select
          label={t("tasks.rules.ifPriority")}
          value={rule.conditions.priority ?? ""}
          options={[
            any,
            ...TASK_PRIORITIES.map((p) => ({
              value: p,
              label: t(`tasks.priority.${p}`),
            })),
          ]}
          onChange={(e) => condition({ priority: e.target.value || undefined })}
        />
        <Select
          label={t("tasks.rules.ifType")}
          value={rule.conditions.type ?? ""}
          options={[
            any,
            ...TASK_TYPES.map((v) => ({
              value: v,
              label: t(`tasks.type.${v}`),
            })),
          ]}
          onChange={(e) => condition({ type: e.target.value || undefined })}
        />
        <Input
          label={t("tasks.rules.ifLabel")}
          value={rule.conditions.label ?? ""}
          onChange={(e) => condition({ label: e.target.value || undefined })}
        />
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={!!rule.conditions.unassigned}
            onChange={(e) =>
              condition({ unassigned: e.target.checked || undefined })
            }
          />
          {t("tasks.rules.ifUnassigned")}
        </label>
      </div>
      {rule.actions.map((action, i) => (
        <RuleActionRow
          key={i}
          action={action}
          statuses={statuses}
          onChange={(next) =>
            set({
              actions: next
                ? rule.actions.map((a, j) => (j === i ? next : a))
                : rule.actions.filter((_, j) => j !== i),
            })
          }
          removable={rule.actions.length > 1}
        />
      ))}
      <div className="flex gap-2">
        {rule.actions.length < TASK_RULE_LIMITS.actions && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => set({ actions: [...rule.actions, NEW_ACTION] })}
          >
            <Plus size={13} aria-hidden="true" /> {t("tasks.rules.addAction")}
          </Button>
        )}
        <span className="flex-1" />
        <Button type="button" variant="outline" size="sm" onClick={onCancel}>
          {t("tasks.rules.cancel")}
        </Button>
        <Button type="submit" variant="primary" size="sm">
          {t("tasks.rules.save")}
        </Button>
      </div>
    </form>
  );
}
