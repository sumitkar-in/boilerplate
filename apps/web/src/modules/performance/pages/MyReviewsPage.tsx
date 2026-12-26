import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useAsyncData } from "@boilerplate/ui-common";
import { myReviews } from "../api/reviews";
import { AssessmentForm } from "../components/AssessmentForm";
import { ReviewDetail } from "../components/ReviewDetail";
import { ReviewTable } from "../components/ReviewTable";

/** What you have to write, your own reviews, and those you manage. */
export function MyReviewsPage() {
  const { t } = useTranslation();
  const { data, reload } = useAsyncData(myReviews, t("performance.failed"));
  const [open, setOpen] = useState<string | null>(null);
  const done = () => void reload();
  return (
    <>
      {data?.toWrite.map((task) => (
        <AssessmentForm key={task.id} task={task} onDone={done} />
      ))}
      <h3>{t("performance.reviews.own")}</h3>
      <ReviewTable rows={data?.own ?? []} onOpen={setOpen} />
      {!!data?.toManage.length && (
        <>
          <h3>{t("performance.reviews.toManage")}</h3>
          <ReviewTable rows={data.toManage} onOpen={setOpen} />
        </>
      )}
      {open && (
        <ReviewDetail key={open} actor="own" id={open} onChanged={done} />
      )}
    </>
  );
}
