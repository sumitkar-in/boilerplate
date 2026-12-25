import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus, Trash2 } from "lucide-react";
import { Button, Input, Modal } from "@boilerplate/ui-common";
import { saveTemplate, type Step, type Template } from "../api/onboarding";
import { StepRow } from "./StepRow";
import { useAct } from "./useAct";

const blank: Step = {
  title: "",
  kind: "other",
  assignedTo: "new_hire",
  dueDays: 0,
  isRequired: true,
};

export function ChecklistModal({
  template,
  onClose,
  onDone,
}: {
  template: Template | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const act = useAct();
  const [name, setName] = useState(template?.name ?? "");
  const [steps, setSteps] = useState<Step[]>(
    () =>
      template?.tasks.map((s) => ({
        title: s.title,
        kind: s.kind,
        assignedTo: s.assignedTo,
        dueDays: s.dueDays,
        isRequired: s.isRequired,
      })) ?? [blank],
  );
  const ready =
    name.trim() && steps.length && steps.every((s) => s.title.trim());

  async function submit() {
    const body = { name, description: template?.description, tasks: steps };
    if (!(await act(() => saveTemplate(body, template?.id)))) return;
    onDone();
    onClose();
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t("onboarding.checklist")}
      maxWidth="860px"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("onboarding.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={!ready}
            onClick={() => void submit()}
          >
            {t("onboarding.save")}
          </Button>
        </>
      }
    >
      <Input
        label={t("onboarding.fields.name")}
        value={name}
        maxLength={255}
        onChange={(e) => setName(e.target.value)}
      />
      {steps.map((step, i) => (
        <div key={i} className="flex flex-wrap items-end gap-2">
          <StepRow
            id={`step-${i}`}
            step={step}
            onChange={(next) =>
              setSteps(steps.map((s, j) => (j === i ? next : s)))
            }
          />
          <Button
            variant="ghost"
            size="sm"
            aria-label={t("onboarding.remove")}
            onClick={() => setSteps(steps.filter((_, j) => j !== i))}
          >
            <Trash2 size={14} aria-hidden="true" />
          </Button>
        </div>
      ))}
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setSteps([...steps, blank])}
      >
        <Plus size={14} aria-hidden="true" />
        {t("onboarding.addStep")}
      </Button>
    </Modal>
  );
}
