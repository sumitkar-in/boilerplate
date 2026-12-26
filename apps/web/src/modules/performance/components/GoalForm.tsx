import { useState } from "react";
import { useTranslation } from "react-i18next";
import { GOAL_KINDS } from "@boilerplate/contracts";
import { Button, Input, Modal, Select } from "@boilerplate/ui-common";
import { EmployeePicker } from "../../../core/components/EmployeePicker";
import { addGoal, type Goal, type GoalView } from "../api/performance";
import { useAct } from "./useAct";

const BLANK = {
  employeeId: "",
  kind: "goal",
  title: "",
  parentId: "",
  unit: "%",
  targetValue: "100",
  weight: "0",
  dueOn: "",
};

/** A new goal, KPI, objective or key result. */
export function GoalForm({
  view,
  parents,
  onClose,
  onDone,
}: {
  view: GoalView;
  /** Goals a new one can sit under. */
  parents: Goal[];
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const act = useAct();
  const [form, setForm] = useState(BLANK);
  const [saving, setSaving] = useState(false);
  const set = (key: keyof typeof BLANK) => (v: string) =>
    setForm((f) => ({ ...f, [key]: v }));
  const forSomeone = view !== "mine";
  const save = async () => {
    setSaving(true);
    const { employeeId, parentId, dueOn, ...rest } = form;
    const ok = await act(() =>
      addGoal(view, {
        ...rest,
        targetValue: Number(rest.targetValue),
        weight: Number(rest.weight),
        ...(forSomeone && { employeeId }),
        ...(parentId && { parentId }),
        ...(dueOn && { dueOn }),
      }),
    );
    setSaving(false);
    if (!ok) return;
    onDone();
    onClose();
  };
  const field = (key: keyof typeof BLANK, type = "text") => (
    <Input
      type={type}
      label={t(`performance.goals.${key}`)}
      value={form[key]}
      onChange={(e) => set(key)(e.target.value)}
    />
  );

  return (
    <Modal
      isOpen
      maxWidth="520px"
      title={t("performance.goals.add")}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("performance.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={
              saving || !form.title.trim() || (forSomeone && !form.employeeId)
            }
            onClick={() => void save()}
          >
            {t("performance.save")}
          </Button>
        </>
      }
    >
      {forSomeone && (
        <EmployeePicker
          label={t("performance.goals.employee")}
          value={form.employeeId}
          onChange={set("employeeId")}
        />
      )}
      <Select
        label={t("performance.goals.kind")}
        value={form.kind}
        onChange={(e) => set("kind")(e.target.value)}
        options={GOAL_KINDS.map((k) => ({
          value: k,
          label: t(`performance.goals.kinds.${k}`),
        }))}
      />
      {field("title")}
      {form.kind === "key_result" && (
        <Select
          label={t("performance.goals.parentId")}
          value={form.parentId}
          onChange={(e) => set("parentId")(e.target.value)}
          options={[
            { value: "", label: "-" },
            ...parents
              .filter(
                (g) =>
                  g.kind === "objective" &&
                  (!forSomeone || g.employeeId === form.employeeId),
              )
              .map((g) => ({ value: g.id, label: g.title })),
          ]}
        />
      )}
      {field("unit")}
      {field("targetValue", "number")}
      {field("weight", "number")}
      {field("dueOn", "date")}
    </Modal>
  );
}
