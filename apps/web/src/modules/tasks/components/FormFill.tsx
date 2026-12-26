import {
  TASK_FORM_LIMITS,
  TASK_REQUEST_LIMITS,
  type TaskFormView,
} from "@boilerplate/contracts";
import { Button, Input, Textarea } from "@boilerplate/ui-common";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { FormAnswers } from "../api/forms";

/** A request form as it is filled in. Someone without an account is also asked who they are. */
export function FormFill({
  form,
  askWho,
  onSend,
}: {
  form: TaskFormView;
  askWho: boolean;
  onSend: (answers: FormAnswers) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [answers, setAnswers] = useState<string[]>([]);
  const [who, setWho] = useState({ name: "", email: "" });
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  if (state === "sent") return <p role="status">{t("tasks.forms.thanks")}</p>;
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        setState("sending");
        setError(null);
        onSend({
          title,
          details,
          answers: form.questions.map((_, i) => answers[i] ?? ""),
          ...(askWho ? who : {}),
        }).then(
          () => setState("sent"),
          (e: unknown) => {
            setState("idle");
            setError(e instanceof Error ? e.message : t("tasks.forms.failed"));
          },
        );
      }}
    >
      <h1>{form.name}</h1>
      {form.intro && <p>{form.intro}</p>}
      {askWho && (
        <>
          <Input
            label={t("tasks.forms.yourName")}
            required
            maxLength={TASK_FORM_LIMITS.requesterName}
            value={who.name}
            onChange={(e) => setWho({ ...who, name: e.target.value })}
          />
          <Input
            label={t("tasks.forms.yourEmail")}
            type="email"
            required
            maxLength={TASK_FORM_LIMITS.email}
            value={who.email}
            onChange={(e) => setWho({ ...who, email: e.target.value })}
          />
        </>
      )}
      <Input
        label={t("tasks.requests.subject")}
        required
        maxLength={TASK_REQUEST_LIMITS.title}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />
      <Textarea
        label={t("tasks.requests.details")}
        rows={3}
        maxLength={TASK_REQUEST_LIMITS.details}
        value={details}
        onChange={(e) => setDetails(e.target.value)}
      />
      {form.questions.map((question, i) => (
        <Textarea
          key={`${i}-${question.label}`}
          label={question.label}
          required={question.required}
          rows={2}
          maxLength={TASK_FORM_LIMITS.answer}
          value={answers[i] ?? ""}
          onChange={(e) => {
            const next = [...answers];
            next[i] = e.target.value;
            setAnswers(next);
          }}
        />
      ))}
      {error && <p role="alert">{error}</p>}
      <div>
        <Button type="submit" disabled={state === "sending"}>
          {t("tasks.requests.send")}
        </Button>
      </div>
    </form>
  );
}
