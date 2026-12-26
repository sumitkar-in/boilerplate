import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Select, Textarea } from "@boilerplate/ui-common";
import { writeAssessment, type Task } from "../api/reviews";
import { useAct } from "./useAct";

/** Rating each competency; saving keeps a draft, submitting locks it. */
export function AssessmentForm({
  task,
  onDone,
}: {
  task: Task;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const act = useAct();
  const [scores, setScores] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      task.ratings.map((r) => [r.competencyId, String(r.score)]),
    ),
  );
  const [comment, setComment] = useState(task.comment);
  const send = async (submit: boolean) => {
    const ratings = Object.entries(scores)
      .filter(([, score]) => score)
      .map(([competencyId, score]) => ({
        competencyId,
        score: Number(score),
      }));
    const body = { ratings, comment, submit };
    if (await act(() => writeAssessment(task.id, body))) onDone();
  };
  const title = t("performance.reviews.taskTitle", {
    name: task.employeeName,
    cycle: task.cycle,
    kind: t(`performance.reviews.kinds.${task.kind}`),
  });

  return (
    <section aria-label={title} className="ui-page-body">
      <h3>{title}</h3>
      {task.competencies.map((c) => (
        <Select
          key={c.id}
          label={c.name}
          value={scores[c.id] ?? ""}
          onChange={(e) => setScores((s) => ({ ...s, [c.id]: e.target.value }))}
          options={[
            { value: "", label: "-" },
            ...task.scale.map((l) => ({
              value: String(l.score),
              label: `${l.score} - ${l.label}`,
            })),
          ]}
        />
      ))}
      <Textarea
        label={t("performance.reviews.comment")}
        maxLength={4000}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
      />
      <Button variant="secondary" onClick={() => void send(false)}>
        {t("performance.reviews.draft")}
      </Button>{" "}
      <Button
        variant="primary"
        disabled={task.competencies.some((c) => !scores[c.id])}
        onClick={() => void send(true)}
      >
        {t("performance.reviews.submit")}
      </Button>
    </section>
  );
}
