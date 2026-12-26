import { useTranslation } from "react-i18next";
import type { Review } from "../api/reviews";

/** What has been written about a review, as far as this viewer may read it. */
export function AssessmentList({ review }: { review: Review }) {
  const { t } = useTranslation();
  const name = new Map(review.cycle.competencies.map((c) => [c.id, c.name]));
  return (
    <>
      <ul>
        {review.assessments.map((a) => (
          <li key={a.id}>
            <strong>
              {t(`performance.reviews.kinds.${a.kind}`)} · {a.assessorName}
            </strong>
            {": "}
            {a.submittedAt
              ? a.ratings
                  .map((r) => `${name.get(r.competencyId)} ${r.score}`)
                  .join(", ")
              : t("performance.reviews.waiting")}
            {a.submittedAt && a.comment && <p>{a.comment}</p>}
          </li>
        ))}
      </ul>
      {review.feedback && (
        <div>
          <p>
            {t("performance.reviews.feedback", {
              count: review.feedback.responses,
              score: review.feedback.score ?? "-",
            })}
          </p>
          <ul>
            {review.feedback.comments.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
