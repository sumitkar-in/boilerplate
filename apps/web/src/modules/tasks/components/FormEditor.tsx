import { useBusy } from "../hooks/useBusy";
import {
  TASK_FORM_LIMITS,
  type TaskFormQuestion,
} from "@boilerplate/contracts";
import { Button, Input, Textarea } from "@boilerplate/ui-common";
import { Plus, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { createForm } from "../api/forms";
import { useAction } from "../hooks/useAction";

export function FormEditor({
  projectId,
  onAdded,
}: {
  projectId: string;
  onAdded: () => void;
}) {
  const { t } = useTranslation();
  const run = useAction();
  const { busy, once } = useBusy();
  const [name, setName] = useState("");
  const [intro, setIntro] = useState("");
  const [questions, setQuestions] = useState<TaskFormQuestion[]>([]);
  const change = (index: number, patch: Partial<TaskFormQuestion>) =>
    setQuestions((all) =>
      all.map((q, i) => (i === index ? { ...q, ...patch } : q)),
    );

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void once(() =>
          run(() => createForm(projectId, { name, intro, questions })).then(
            (ok) => {
              if (!ok) return;
              setName("");
              setIntro("");
              setQuestions([]);
              onAdded();
            },
          ),
        );
      }}
    >
      <Input
        label={t("tasks.forms.name")}
        required
        maxLength={TASK_FORM_LIMITS.name}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <Textarea
        label={t("tasks.forms.intro")}
        rows={2}
        maxLength={TASK_FORM_LIMITS.intro}
        value={intro}
        onChange={(e) => setIntro(e.target.value)}
      />
      {questions.map((question, i) => (
        <div key={i} className="flex flex-wrap items-end gap-2">
          <Input
            label={`${t("tasks.forms.question")} ${i + 1}`}
            required
            maxLength={TASK_FORM_LIMITS.label}
            value={question.label}
            onChange={(e) => change(i, { label: e.target.value })}
          />
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={question.required}
              onChange={(e) => change(i, { required: e.target.checked })}
            />
            <span>{t("tasks.forms.required")}</span>
          </label>
          <button
            type="button"
            aria-label={`${t("tasks.delete")}: ${t("tasks.forms.question")} ${i + 1}`}
            onClick={() =>
              setQuestions((all) => all.filter((_, at) => at !== i))
            }
          >
            <X size={13} aria-hidden="true" />
          </button>
        </div>
      ))}
      <div className="flex gap-2">
        {questions.length < TASK_FORM_LIMITS.questions && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setQuestions((all) => [...all, { label: "", required: false }])
            }
          >
            <Plus size={13} aria-hidden="true" /> {t("tasks.forms.addQuestion")}
          </Button>
        )}
        <Button type="submit" size="sm" disabled={busy}>
          {t("tasks.forms.create")}
        </Button>
      </div>
    </form>
  );
}
