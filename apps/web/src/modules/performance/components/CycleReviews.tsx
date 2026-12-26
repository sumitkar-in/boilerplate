import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAsyncData } from "@boilerplate/ui-common";
import { cycleReviews } from "../api/reviews";
import { ReviewDetail } from "./ReviewDetail";
import { ReviewTable } from "./ReviewTable";

export function CycleReviews({
  cycleId,
  onChanged,
}: {
  cycleId: string;
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const load = useCallback(() => cycleReviews(cycleId), [cycleId]);
  const { data, reload } = useAsyncData(load, t("performance.failed"));
  const [open, setOpen] = useState<string | null>(null);
  return (
    <>
      <ReviewTable rows={data ?? []} onOpen={setOpen} />
      {open && (
        <ReviewDetail
          key={open}
          actor="hr"
          id={open}
          onChanged={() => {
            void reload();
            onChanged();
          }}
        />
      )}
    </>
  );
}
