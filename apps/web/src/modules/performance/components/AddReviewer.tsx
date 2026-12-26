import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Select } from "@boilerplate/ui-common";
import { EmployeePicker } from "../../../core/components/EmployeePicker";
import { addReviewer, type Actor } from "../api/reviews";
import { useAct } from "./useAct";

/** Asking a peer or a report for feedback. */
export function AddReviewer({
  actor,
  reviewId,
  onDone,
}: {
  actor: Actor;
  reviewId: string;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const act = useAct();
  const [employeeId, setEmployeeId] = useState("");
  const [kind, setKind] = useState("peer");
  const add = async () => {
    if (!(await act(() => addReviewer(actor, reviewId, { employeeId, kind }))))
      return;
    setEmployeeId("");
    onDone();
  };
  return (
    <div className="flex items-end gap-2">
      <EmployeePicker
        label={t("performance.reviews.askFrom")}
        value={employeeId}
        onChange={setEmployeeId}
      />
      <Select
        aria-label={t("performance.reviews.askAs")}
        value={kind}
        onChange={(e) => setKind(e.target.value)}
        options={(["peer", "report"] as const).map((k) => ({
          value: k,
          label: t(`performance.reviews.kinds.${k}`),
        }))}
      />
      <Button variant="ghost" disabled={!employeeId} onClick={() => void add()}>
        {t("performance.reviews.ask")}
      </Button>
    </div>
  );
}
