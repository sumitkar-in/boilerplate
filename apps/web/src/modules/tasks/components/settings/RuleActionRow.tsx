import {
  TASK_ASSIGN_STRATEGIES,
  TASK_LIMITS,
  TASK_NOTIFY_TARGETS,
  TASK_PRIORITIES,
  TASK_RULE_ACTIONS,
  type TaskRuleAction,
  type TaskRuleActionType,
} from "@boilerplate/contracts";
import { Button, Input, Select } from "@boilerplate/ui-common";
import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { TaskStatusRow } from "../../api";
import type { Employee } from "../../../employees/api";

export function RuleActionRow({
  action,
  statuses,
  employees,
  removable,
  onChange,
}: {
  action: TaskRuleAction;
  statuses: TaskStatusRow[];
  employees: Employee[];
  removable: boolean;
  onChange: (next: TaskRuleAction | null) => void;
}) {
  const { t } = useTranslation();
  const defaults: Record<TaskRuleActionType, TaskRuleAction> = {
    set_status: { type: "set_status", status: statuses[0]?.key ?? "" },
    set_priority: { type: "set_priority", priority: "high" },
    add_label: { type: "add_label", label: "" },
    assign: { type: "assign", strategy: "round_robin" },
    notify: { type: "notify", to: "managers" },
  };
  const pick = (
    label: string,
    value: string,
    options: { value: string; label: string }[],
    apply: (value: string) => Partial<TaskRuleAction>,
  ) => (
    <Select
      label={label}
      value={value}
      options={options}
      onChange={(e) => onChange({ ...action, ...apply(e.target.value) })}
    />
  );
  const named = (group: string, values: readonly string[]) =>
    values.map((v) => ({ value: v, label: t(`${group}.${v}`) }));

  return (
    <div className="flex flex-wrap items-end gap-2">
      <Select
        label={t("tasks.rules.then")}
        value={action.type}
        options={named("tasks.rules.actions", TASK_RULE_ACTIONS)}
        onChange={(e) =>
          onChange(defaults[e.target.value as TaskRuleActionType])
        }
      />
      {action.type === "set_status" &&
        pick(
          t("tasks.rules.status"),
          action.status ?? "",
          statuses.map((s) => ({ value: s.key, label: s.name })),
          (status) => ({ status }),
        )}
      {action.type === "set_priority" &&
        pick(
          t("tasks.rules.ifPriority"),
          action.priority ?? "",
          named("tasks.priority", TASK_PRIORITIES),
          (priority) => ({ priority }),
        )}
      {action.type === "add_label" && (
        <Input
          label={t("tasks.rules.ifLabel")}
          value={action.label ?? ""}
          required
          maxLength={TASK_LIMITS.labelLength}
          onChange={(e) => onChange({ ...action, label: e.target.value })}
        />
      )}
      {action.type === "assign" &&
        pick(
          t("tasks.rules.how"),
          action.strategy ?? "",
          named("tasks.rules.strategies", TASK_ASSIGN_STRATEGIES),
          (strategy) => ({
            strategy: strategy as TaskRuleAction["strategy"],
            employeeId: undefined,
          }),
        )}
      {action.strategy === "person" &&
        pick(
          t("tasks.rules.who"),
          action.employeeId ?? "",
          [
            { value: "", label: "-" },
            ...employees.map((p) => ({ value: p.id, label: p.name })),
          ],
          (employeeId) => ({ employeeId }),
        )}
      {action.type === "notify" &&
        pick(
          t("tasks.rules.who"),
          action.to ?? "",
          named("tasks.rules.targets", TASK_NOTIFY_TARGETS),
          (to) => ({ to: to as TaskRuleAction["to"] }),
        )}
      {removable && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={t("tasks.delete")}
          onClick={() => onChange(null)}
        >
          <Trash2 size={13} aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}
