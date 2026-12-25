import { useTranslation } from "react-i18next";
import { Button, useAsyncData, useToast } from "@boilerplate/ui-common";
import { decide, pendingRequests } from "../api/attendance";

/** Attendance requests waiting for the signed-in person. */
export function PendingList() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("attendance.failed");
  const { data, reload } = useAsyncData(pendingRequests, failed);

  async function answer(id: string, decision: "approve" | "reject") {
    try {
      await decide(id, decision);
      await reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  }

  if (!data?.length) return null;
  return (
    <ul className="mb-3">
      {data.map((item) => (
        <li key={item.id} className="flex items-center gap-2">
          <span>{item.title}</span>
          <Button size="sm" onClick={() => void answer(item.id, "approve")}>
            {t("attendance.approve")}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void answer(item.id, "reject")}
          >
            {t("attendance.reject")}
          </Button>
        </li>
      ))}
    </ul>
  );
}
