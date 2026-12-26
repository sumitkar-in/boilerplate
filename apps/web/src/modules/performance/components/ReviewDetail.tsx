import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Button, useAsyncData } from "@boilerplate/ui-common";
import { getReview, submitReview, type Actor } from "../api/reviews";
import { AddReviewer } from "./AddReviewer";
import { AssessmentList } from "./AssessmentList";
import { useAct } from "./useAct";

export function ReviewDetail({
  actor,
  id,
  onChanged,
}: {
  actor: Actor;
  id: string;
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const act = useAct();
  const load = useCallback(() => getReview(actor, id), [actor, id]);
  const { data, reload } = useAsyncData(load, t("performance.failed"));
  if (!data) return null;
  const manages = data.viewer !== "employee" && data.status === "open";
  const send = async () => {
    if (!(await act(() => submitReview(actor, id)))) return;
    await reload();
    onChanged();
  };
  return (
    <section className="ui-page-body" aria-label={data.employeeName}>
      <h3>
        {data.employeeName} · {data.cycle.name} ·{" "}
        {t(`performance.reviews.statuses.${data.status}`)}
      </h3>
      <p>
        {t("performance.reviews.scores", {
          final: data.finalScore ?? "-",
          goals: data.goalScore ?? "-",
        })}
      </p>
      <AssessmentList review={data} />
      {manages && (
        <>
          <AddReviewer
            actor={actor}
            reviewId={id}
            onDone={() => void reload()}
          />
          <Button variant="primary" onClick={() => void send()}>
            {t("performance.reviews.sendForApproval")}
          </Button>
        </>
      )}
    </section>
  );
}
