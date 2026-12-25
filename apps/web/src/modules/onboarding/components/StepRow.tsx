import { useTranslation } from "react-i18next";
import { Checkbox, Input, Select } from "@boilerplate/ui-common";
import {
  ONBOARDING_ASSIGNEES,
  ONBOARDING_TASK_KINDS,
  type OnboardingAssignee,
  type OnboardingTaskKind,
} from "@boilerplate/contracts";
import type { Step } from "../api/onboarding";

export function StepRow({
  id,
  step,
  onChange,
}: {
  /** Keeps each row's field ids apart, so a label points at its own field. */
  id: string;
  step: Step;
  onChange: (step: Step) => void;
}) {
  const { t } = useTranslation();
  const set = (patch: Partial<Step>) => onChange({ ...step, ...patch });
  return (
    <>
      <Input
        label={t("onboarding.fields.step")}
        id={`${id}-step`}
        value={step.title}
        maxLength={255}
        onChange={(e) => set({ title: e.target.value })}
      />
      <Select
        label={t("onboarding.fields.kind")}
        id={`${id}-kind`}
        value={step.kind}
        onChange={(e) => set({ kind: e.target.value as OnboardingTaskKind })}
        options={ONBOARDING_TASK_KINDS.map((value) => ({
          value,
          label: t(`onboarding.kinds.${value}`),
        }))}
      />
      <Select
        label={t("onboarding.assignee")}
        id={`${id}-assignee`}
        value={step.assignedTo}
        onChange={(e) =>
          set({ assignedTo: e.target.value as OnboardingAssignee })
        }
        options={ONBOARDING_ASSIGNEES.map((value) => ({
          value,
          label: t(`onboarding.assignees.${value}`),
        }))}
      />
      <Input
        label={t("onboarding.fields.dueDays")}
        id={`${id}-dueDays`}
        type="number"
        value={String(step.dueDays)}
        onChange={(e) => set({ dueDays: Math.trunc(Number(e.target.value)) })}
      />
      <Checkbox
        label={t("onboarding.fields.required")}
        id={`${id}-required`}
        checked={step.isRequired}
        onChange={(e) => set({ isRequired: e.target.checked })}
      />
    </>
  );
}
