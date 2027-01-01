import {
  TASK_LIMITS,
  TASK_PRIORITIES,
  TASK_TYPES,
  type TaskRuleConditions,
} from "@boilerplate/contracts";
import { Input, Select } from "@boilerplate/ui-common";
import { useTranslation } from "react-i18next";

/** What a task must look like for the rule to act on it. */
export function RuleConditions({
  value,
  onChange,
}: {
  value: TaskRuleConditions;
  onChange: (patch: TaskRuleConditions) => void;
}) {
  const { t } = useTranslation();
  const any = { value: "", label: t("tasks.rules.any") };
  return (
    <div className="flex flex-wrap items-end gap-2">
      <Select
        label={t("tasks.rules.ifPriority")}
        value={value.priority ?? ""}
        options={[
          any,
          ...TASK_PRIORITIES.map((p) => ({
            value: p,
            label: t(`tasks.priority.${p}`),
          })),
        ]}
        onChange={(e) => onChange({ priority: e.target.value || undefined })}
      />
      <Select
        label={t("tasks.rules.ifType")}
        value={value.type ?? ""}
        options={[
          any,
          ...TASK_TYPES.map((v) => ({
            value: v,
            label: t(`tasks.type.${v}`),
          })),
        ]}
        onChange={(e) => onChange({ type: e.target.value || undefined })}
      />
      <Input
        label={t("tasks.rules.ifLabel")}
        value={value.label ?? ""}
        maxLength={TASK_LIMITS.labelLength}
        onChange={(e) => onChange({ label: e.target.value || undefined })}
      />
      <label className="checkbox-row">
        <input
          type="checkbox"
          checked={!!value.unassigned}
          onChange={(e) =>
            onChange({ unassigned: e.target.checked || undefined })
          }
        />
        {t("tasks.rules.ifUnassigned")}
      </label>
    </div>
  );
}
